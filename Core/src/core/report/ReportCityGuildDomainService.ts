import {
	Player, Players
} from "../database/game/models/Player";
import { City } from "../../data/City";
import Guild, { Guilds } from "../database/game/models/Guild";
import {
	GUILD_DOMAIN_ERROR, GuildBuilding, GuildDomainConstants, GuildDomainError
} from "../../../../Lib/src/constants/GuildDomainConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityOfferChangedRes,
	CommandReportGuildDomainNotEnoughTreasuryRes,
	CommandReportGuildDomainPurchaseRes,
	CommandReportGuildDomainRelocateRes,
	CommandReportGuildDomainUpgradeErrorRes,
	CommandReportGuildDomainUpgradeReq,
	CommandReportGuildDomainUpgradeRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { GuildUtils } from "../utils/GuildUtils";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { crowniclesInstance } from "../../app";
import { MissionsController } from "../missions/MissionsController";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import type {
	GuildDomainPurchaseLogParams,
	GuildDomainUpgradeLogParams
} from "../database/logs/LogsCityLogger";

const BUILDING_LEVEL_FIELDS: Record<GuildBuilding, keyof Guild> = {
	[GuildBuilding.SHOP]: "shopLevel",
	[GuildBuilding.SHELTER]: "shelterLevel",
	[GuildBuilding.PANTRY]: "pantryLevel",
	[GuildBuilding.TRAINING_GROUND]: "trainingGroundLevel",
	[GuildBuilding.RECRUITMENT_OFFICE]: "recruitmentOfficeLevel"
};

function logGuildDomainPurchase(params: GuildDomainPurchaseLogParams): void {
	crowniclesInstance?.logsDatabase.logGuildDomainPurchase(params).then();
}

function logGuildDomainUpgrade(params: GuildDomainUpgradeLogParams | null): void {
	if (params === null) {
		return;
	}
	crowniclesInstance?.logsDatabase.logGuildDomainUpgrade(params).then();
}

type GuildDomainNotaryOutcome =
	| { kind: "alreadyHere" }
	| {
		kind: "insufficient"; missing: number;
	}
	| {
		kind: "ok"; guild: Guild; isRelocation: boolean; fromCityId: string | null; cost: number;
	};

/**
 * Validate and pay the purchase or relocation of the domain, on the locked guild row
 */
async function applyGuildDomainNotaryUnderLock(guild: Locked<Guild>, player: Player, city: City): Promise<GuildDomainNotaryOutcome | null> {
	if (guild.chiefId !== player.id) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to use guild domain notary but is not guild chief.`);
		return null;
	}

	// A confirmation queued behind the one that brought the domain here must not pay a relocation to the same city
	if (guild.domainCityId === city.id) {
		return { kind: "alreadyHere" };
	}

	const isRelocation = guild.domainCityId !== null;
	const fromCityId = guild.domainCityId;
	const cost = isRelocation
		? GuildDomainConstants.DOMAIN_RELOCATION_COST
		: GuildDomainConstants.DOMAIN_PURCHASE_COST;

	if (guild.treasury < cost) {
		return {
			kind: "insufficient", missing: cost - guild.treasury
		};
	}

	guild.treasury -= cost;
	guild.domainCityId = city.id;
	await guild.save();

	return {
		kind: "ok", guild, isRelocation, fromCityId, cost
	};
}

/**
 * Push the refusal packet matching an outcome that did not change the domain
 * @returns true when the domain was bought or relocated
 */
function pushGuildDomainNotaryRefusal(outcome: GuildDomainNotaryOutcome, response: CrowniclesPacket[]): outcome is Extract<GuildDomainNotaryOutcome, { kind: "ok" }> {
	if (outcome.kind === "alreadyHere") {
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
		return false;
	}
	if (outcome.kind === "insufficient") {
		response.push(makePacket(CommandReportGuildDomainNotEnoughTreasuryRes, {
			missingTreasury: outcome.missing
		}));
		return false;
	}
	return true;
}

export async function handleGuildDomainNotaryReaction(player: Player, city: City, response: CrowniclesPacket[]): Promise<void> {
	await player.reload();

	if (!player.guildId) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to use guild domain notary but has no guild.`);
		return;
	}

	/*
	 * Lock the guild row for the entire validate-mutate-save sequence so
	 * two concurrent notary calls (e.g. the chief clicking from two
	 * clients) cannot both pass the treasury check on the same stale
	 * snapshot and end up double-debiting (or worse, taking the
	 * treasury negative). The chief eligibility check is also moved
	 * inside the lock since chiefId can change concurrently.
	 */
	const outcome = await Guild.withLocked(player.guildId, guild => applyGuildDomainNotaryUnderLock(guild, player, city));

	if (outcome === null || !pushGuildDomainNotaryRefusal(outcome, response)) {
		return;
	}

	response.push(outcome.isRelocation
		? makePacket(CommandReportGuildDomainRelocateRes, { cost: outcome.cost })
		: makePacket(CommandReportGuildDomainPurchaseRes, { cost: outcome.cost }));

	logGuildDomainPurchase({
		keycloakId: player.keycloakId,
		guild: outcome.guild,
		cityId: city.id,
		fromCityId: outcome.fromCityId,
		isRelocation: outcome.isRelocation,
		cost: outcome.cost
	});

	await MissionsController.update(player, response, { missionId: "joinGuildHouse" });
}

interface ResolvedUpgrade {
	guild: Guild;
	building: GuildBuilding;
	currentLevel: number;
	upgradeCost: number;
}

async function loadAuthorizedGuild(
	keycloakId: string
): Promise<{ guild: Guild } | GuildDomainError> {
	const player = await Players.getByKeycloakId(keycloakId);
	if (!player || !player.guildId) {
		return GUILD_DOMAIN_ERROR.NO_GUILD;
	}
	const guild = await Guilds.getById(player.guildId);
	if (!guild || guild.domainCityId === null) {
		return GUILD_DOMAIN_ERROR.NO_DOMAIN;
	}
	if (guild.chiefId !== player.id) {
		return GUILD_DOMAIN_ERROR.NOT_AUTHORIZED;
	}
	return { guild };
}

function validateBuildingUpgrade(guild: Guild, packet: CommandReportGuildDomainUpgradeReq): ResolvedUpgrade | GuildDomainError {
	const { building } = packet;
	if (!Object.values(GuildBuilding).includes(building)) {
		return GUILD_DOMAIN_ERROR.INVALID_BUILDING;
	}
	const currentLevel = guild.getDataValue(BUILDING_LEVEL_FIELDS[building]) as number;
	if (packet.expectedLevel !== undefined && currentLevel !== packet.expectedLevel) {
		return GUILD_DOMAIN_ERROR.CANNOT_BUY;
	}
	const upgradeCost = GuildDomainConstants.getBuildingUpgradeCost(building, currentLevel);
	if (upgradeCost === null) {
		return GUILD_DOMAIN_ERROR.MAX_LEVEL;
	}
	const requiredGuildLevel = GuildDomainConstants.getBuildingRequiredGuildLevel(building, currentLevel)!;
	if (guild.level < requiredGuildLevel) {
		return GUILD_DOMAIN_ERROR.GUILD_LEVEL_TOO_LOW;
	}
	if (guild.treasury < upgradeCost) {
		return GUILD_DOMAIN_ERROR.NOT_ENOUGH_TREASURY;
	}
	return {
		guild, building, currentLevel, upgradeCost
	};
}

async function resolveUpgrade(
	keycloakId: string, packet: CommandReportGuildDomainUpgradeReq
): Promise<ResolvedUpgrade | GuildDomainError> {
	const authResult = await loadAuthorizedGuild(keycloakId);
	if (typeof authResult === "string") {
		return authResult;
	}
	return validateBuildingUpgrade(authResult.guild, packet);
}

export async function handleGuildDomainUpgrade(keycloakId: string, packet: CommandReportGuildDomainUpgradeReq, response: CrowniclesPacket[]): Promise<void> {
	const fastResolved = await resolveUpgrade(keycloakId, packet);
	if (typeof fastResolved === "string") {
		response.push(makePacket(CommandReportGuildDomainUpgradeErrorRes, { error: fastResolved }));
		return;
	}

	/*
	 * Re-validate against the locked guild row before mutating: another
	 * concurrent upgrade or treasury-spending handler may have changed
	 * `treasury` / building level / guild level between our fast-fail
	 * and the lock acquisition. The packet ordering (Upgrade response
	 * pushed BEFORE GuildLevelUpPacket from addExperience) is preserved
	 * inside the lock so the front-end correlation callback still
	 * resolves on the upgrade packet.
	 */
	const logParams = await Guild.withLocked(fastResolved.guild.id, async guild => {
		if (guild.chiefId !== fastResolved.guild.chiefId) {
			response.push(makePacket(CommandReportGuildDomainUpgradeErrorRes, { error: GUILD_DOMAIN_ERROR.NOT_AUTHORIZED }));
			return null;
		}
		const revalidated = validateBuildingUpgrade(guild, packet);
		if (typeof revalidated === "string") {
			response.push(makePacket(CommandReportGuildDomainUpgradeErrorRes, { error: revalidated }));
			return null;
		}

		const {
			building, currentLevel, upgradeCost
		} = revalidated;
		guild.treasury -= upgradeCost;
		guild.setDataValue(BUILDING_LEVEL_FIELDS[building] as string, currentLevel + 1);

		const xpGained = GuildUtils.calculateAmountOfXPToAdd(Math.round(upgradeCost * GuildDomainConstants.UPGRADE_XP_RATIO));

		response.push(makePacket(CommandReportGuildDomainUpgradeRes, {
			building,
			newLevel: currentLevel + 1,
			cost: upgradeCost,
			newTreasury: guild.treasury,
			xpGained
		}));

		/*
		 * Spending treasury on a building upgrade also grants guild experience.
		 * We use the regular XP formula but on only 10% of the cost (upgrades are expensive
		 * and would otherwise grant disproportionately large amounts of XP).
		 */
		await guild.addExperience({
			amount: xpGained,
			response,
			reason: NumberChangeReason.GUILD_DOMAIN_UPGRADE
		});

		await guild.save();

		const domainCityId = guild.domainCityId;
		if (domainCityId === null) {
			return null;
		}
		return {
			keycloakId,
			guild,
			cityId: domainCityId,
			building,
			newLevel: currentLevel + 1,
			cost: upgradeCost,
			xpGained
		};
	});
	logGuildDomainUpgrade(logParams);
}
