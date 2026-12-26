import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../../core/database/game/models/PlayerMissionsInfo";
import {
	Guild, Guilds
} from "../../core/database/game/models/Guild";
import {
	CommandGuildCreateAcceptPacketRes,
	CommandGuildCreatePacketReq,
	CommandGuildCreatePacketRes,
	CommandGuildCreateRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandGuildCreatePacket";
import {
	findTextIssue, normalizeText
} from "../../../../Lib/src/utils/TextRuleUtils";
import { TextRuleConstants } from "../../../../Lib/src/constants/TextRuleConstants";
import { GuildConstants } from "../../../../Lib/src/constants/GuildConstants";
import { ReactionCollectorGuildCreate } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildCreate";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { GuildCreateConstants } from "../../../../Lib/src/constants/GuildCreateConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { LogsDatabase } from "../../core/database/logs/LogsDatabase";
import { MissionsController } from "../../core/missions/MissionsController";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { withLockedEntities } from "../../../../Lib/src/locks/withLockedEntities";
import { LogsQuestRequests } from "../../core/database/logs/requests/LogsQuestRequests";
import { notifyQuestStepCompleted } from "../../core/quests/Quests";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { refuseSpendingWhileInDebt } from "../../core/death/FrozenMoney";

/**
 * Check if the player can create a guild with the given name at this exact moment
 * @param player
 * @param guildName
 * @param response
 */
async function canCreateGuild(player: Player, guildName: string, response: CrowniclesPacket[]): Promise<boolean> {
	const guild = player.guildId ? await Guilds.getById(player.guildId) : null;
	if (guild) {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: true
		}));
		return false;
	}
	let existingGuild;
	try {
		existingGuild = await Guilds.getByName(guildName);
	}
	catch {
		existingGuild = null;
	}

	if (existingGuild) {
		// A guild with this name already exists
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: false,
			guildNameIsAvailable: false
		}));
		return false;
	}

	if (findTextIssue(guildName, TextRuleConstants.GUILD_NAME) !== null) {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: false,
			guildNameIsAvailable: true,
			guildNameIsAcceptable: false
		}));
		return false;
	}

	if (refuseSpendingWhileInDebt(player, response)) {
		return false;
	}

	if (player.money < GuildCreateConstants.PRICE) {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: false,
			guildNameIsAvailable: true,
			guildNameIsAcceptable: true,
			missingMoney: GuildCreateConstants.PRICE - player.money
		}));
		return false;
	}

	return true;
}

/**
 * Outcome of the in-lock create body. Lets the outer caller
 * surface the right error packet without re-deriving state
 * outside of the critical section.
 */
type GuildCreateOutcome =
	| { kind: "OK" }
	| { kind: "alreadyInGuild" }
	| { kind: "nameTaken" }
	| {
		kind: "noMoney"; missingMoney: number;
	};

type GuildCreateLocked = {
	player: Player;
};

/**
 * In-lock body for the guild-create flow. Re-validates that the
 * locked player has not joined another guild, that the chosen
 * name is still free, and that the player can still afford the
 * price before creating the guild atomically with the player's
 * guildId update and money debit.
 */
async function applyLockedAcceptGuildCreate(
	response: CrowniclesPacket[],
	locked: GuildCreateLocked,
	guildName: string
): Promise<GuildCreateOutcome> {
	const { player } = locked;

	if (player.guildId !== null) {
		return { kind: "alreadyInGuild" };
	}

	let existingGuild;
	try {
		existingGuild = await Guilds.getByName(guildName);
	}
	catch {
		existingGuild = null;
	}
	if (existingGuild) {
		return { kind: "nameTaken" };
	}

	if (player.money < GuildCreateConstants.PRICE) {
		return {
			kind: "noMoney", missingMoney: GuildCreateConstants.PRICE - player.money
		};
	}

	const newGuild = await Guild.create({
		name: guildName,
		chiefId: player.id,
		treasury: GuildCreateConstants.INITIAL_TREASURY
	});
	await player.spendMoney({
		amount: GuildCreateConstants.PRICE,
		response,
		reason: NumberChangeReason.GUILD_CREATE
	});
	player.guildId = newGuild.id;
	newGuild.updateLastDailyAt();
	await Promise.all([
		newGuild.save(),
		player.save()
	]);

	// Read before logging the creation, which is not awaited
	const firstGuild = !await LogsQuestRequests.hasEverBeenInAGuild(player.keycloakId);
	LogsDatabase.logGuildCreation(player.keycloakId, newGuild)
		.then();
	await MissionsController.update(player, response, { missionId: "joinGuild" });
	await MissionsController.update(player, response, {
		missionId: "guildLevel",
		count: newGuild.level,
		set: true
	});
	if (firstGuild) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.SEALED_LETTER,
			stepId: "joinGuild"
		});
	}

	response.push(makePacket(CommandGuildCreateAcceptPacketRes, { guildName }));
	return { kind: "OK" };
}

async function acceptGuildCreate(player: Player, guildName: string, response: CrowniclesPacket[]): Promise<void> {
	await PlayerMissionsInfos.getOfPlayer(player.id);
	const outcome = await withLockedEntities(
		[Player.lockKey(player.id), PlayerMissionsInfo.lockKey(player.id)] as const,
		async ([lockedPlayer]) => await applyLockedAcceptGuildCreate(
			response,
			{ player: lockedPlayer },
			guildName
		)
	);

	if (outcome.kind === "OK") {
		return;
	}

	if (outcome.kind === "alreadyInGuild") {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: true
		}));
	}
	else if (outcome.kind === "nameTaken") {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: false,
			guildNameIsAvailable: false
		}));
	}
	else {
		response.push(makePacket(CommandGuildCreatePacketRes, {
			foundGuild: false,
			guildNameIsAvailable: true,
			guildNameIsAcceptable: true,
			missingMoney: outcome.missingMoney
		}));
	}
}

export default class GuildCreateCommand {
	@commandRequires(CommandGuildCreatePacketReq, {
		action: BLOCKABLE_ACTIONS.GUILD_CREATION,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: GuildConstants.REQUIRED_LEVEL,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandGuildCreatePacketReq, context: PacketContext): Promise<void> {
		const guildName = normalizeText(packet.askedGuildName);
		if (!await canCreateGuild(player, guildName, response)) {
			return;
		}

		// Send collector
		const collector = new ReactionCollectorGuildCreate(
			guildName,
			GuildCreateConstants.PRICE
		);

		const endCallback: EndCallback = async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
			const reaction = collector.getFirstReaction();
			if (reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name) {
				await acceptGuildCreate(player, guildName, response);
			}
			else {
				response.push(makePacket(CommandGuildCreateRefusePacketRes, {}));
			}
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.GUILD_CREATE);
		};

		const collectorPacket = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			endCallback
		)
			.block(player.keycloakId, BlockingConstants.REASONS.GUILD_CREATE)
			.build();

		response.push(collectorPacket);
	}
}
