import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	bufferUntilCommit, scheduleAfterCommit
} from "../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	CommandRespawnErrorAlreadyAlive, CommandRespawnPacketRes, CommandRespawnWaitPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	getDebtCap, getFullRecoveryTime, getRespawnHealth, getRespawnHealthRatio, getRespawnScoreLoss, settleRepairBill
} from "../../../../Lib/src/utils/RespawnUtils";
import {
	asMilliseconds, Millisecond, millisecondsToMinutes
} from "../../../../Lib/src/utils/TimeUtils";
import { ReactionCollectorRespawnData } from "../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { RepairBillSettlement } from "../../../../Lib/src/types/RepairBill";
import { getDeathRepairBill } from "./RepairBill";
import {
	LethalAlteration, reapplyLethalAlterationUnderLock
} from "./LethalAlteration";
import { advanceAffection } from "../alterations/PlayerAlterations";
import { buildCurrentAffectionData } from "../alterations/AffectionSheet";
import { Maps } from "../maps/Maps";
import { MapLinkDataController } from "../../data/MapLink";
import { TravelTime } from "../maps/TravelTime";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { crowniclesInstance } from "../../app";

type RespawnCharges = Pick<CommandRespawnPacketRes, "lostScore" | "repairBill" | "paidMoney" | "debtAdded" | "debtErased" | "debt">;

/**
 * Time the dead player spent down since their death, 0 for a player alive
 */
function timeDownOf(player: Player, date: Date): Millisecond {
	return asMilliseconds(date.valueOf() - (player.getDeathDate() ?? date).valueOf());
}

/**
 * When the rest while down gives back the whole health of the dead player, null for a player alive
 * @param player
 */
export function getFullRecoveryDate(player: Player): Date | null {
	const deathDate = player.getDeathDate();
	return deathDate ? new Date(deathDate.valueOf() + getFullRecoveryTime()) : null;
}

/**
 * Whether the dead player rested long enough for /respawn to give back their whole health
 * @param player
 * @param date
 */
export function isFullyRecovered(player: Player, date: Date): boolean {
	return player.isDead() && getRespawnHealthRatio(timeDownOf(player, date)) >= 1;
}

/**
 * The health /respawn gives back now, and the part of it the rest while down gave
 */
type RespawnHealth = {
	health: number;
	restedHealth: number;
};

function getRespawnHealthOf(player: Player, date: Date): RespawnHealth {
	const maxHealth = player.getMaxHealth();
	const health = Math.max(getRespawnHealth(maxHealth, timeDownOf(player, date)), player.getHealthValue());
	return {
		health,
		restedHealth: Math.max(0, health - getRespawnHealth(maxHealth, asMilliseconds(0)))
	};
}

/**
 * How far the rest of a dead player has gone: the health they would come back with now, and when it will be whole.
 * Undefined for a player alive.
 */
export function getRestProgress(player: Player, date: Date): {
	health: number; fullRecoveryAt: number;
} | undefined {
	const fullRecoveryDate = getFullRecoveryDate(player);
	return player.isDead() && fullRecoveryDate
		? {
			health: getRespawnHealthOf(player, date).health, fullRecoveryAt: fullRecoveryDate.valueOf()
		}
		: undefined;
}

/**
 * What a /respawn gives back and costs the dead player, computed before anything changes
 */
type RespawnCost = RespawnHealth & {
	lostScore: number;
	repairBill: number;
	settlement: RepairBillSettlement;
};

async function getRespawnCost(player: Locked<Player>, date: Date): Promise<RespawnCost> {
	const repairBill = await getDeathRepairBill(player);
	return {
		...getRespawnHealthOf(player, date),
		lostScore: getRespawnScoreLoss(player),
		repairBill,
		settlement: settleRepairBill(repairBill, {
			money: player.money,
			debt: player.debt,
			debtCap: getDebtCap(player)
		})
	};
}

function chargesOf(cost: RespawnCost): RespawnCharges {
	const {
		paid, ...debt
	} = cost.settlement;
	return {
		lostScore: cost.lostScore, repairBill: cost.repairBill, paidMoney: paid, ...debt
	};
}

/**
 * What /respawn would give back and cost now, to choose between coming back now and resting longer
 * @param player - A dead player
 * @param date
 */
export async function getRespawnPreview(player: Player, date: Date): Promise<ReactionCollectorRespawnData> {
	const cost = await getRespawnCost(player, date);
	const alterationId = player.deathEffectId ?? buildCurrentAffectionData(player)?.id;
	return {
		health: cost.health,
		maxHealth: player.getMaxHealth(),
		fullRecoveryAt: getFullRecoveryDate(player)?.valueOf() ?? date.valueOf(),
		...chargesOf(cost),
		...alterationId ? { alterationId } : {}
	};
}

/**
 * Give back a share of the health and take the score and the repair bill: the money carried pays first, the rest is owed at the notary
 */
async function payRespawnCostUnderLock(player: Locked<Player>, cost: RespawnCost, response: CrowniclesPacket[]): Promise<void> {
	await player.addHealth({
		amount: cost.health - player.getHealthValue(),
		response,
		reason: NumberChangeReason.RESPAWN,
		missionHealthParameter: {
			shouldPokeMission: false,
			overHealCountsForMission: false
		}
	});
	await player.addScore({
		amount: -cost.lostScore,
		response,
		reason: NumberChangeReason.RESPAWN
	});
	if (cost.settlement.paid > 0) {
		await player.addMoney({
			amount: -cost.settlement.paid,
			response,
			reason: NumberChangeReason.REPAIR_BILL,
			ignoreBlessing: true
		});
	}

	// Remove rage in case the player died while in the pve island
	await player.setRage(0, NumberChangeReason.RESPAWN);
	player.debt = cost.settlement.debt;

	// Back to life: nothing left to tell about the rest
	player.convalescenceNotified = true;
	await player.save();
}

/**
 * The affection kept through the death did not run while the player was down: it resumes where it stood, without the
 * health loss nor the end the rest would have brought
 * @param player - The player, still down
 * @param date
 */
async function resumeAffectionUnderLock(player: Locked<Player>, date: Date): Promise<void> {
	advanceAffection(player, asMilliseconds(-timeDownOf(player, date)));
	await player.save();
}

/**
 * The trip of the player starts again from its beginning
 */
async function restartTravelUnderLock(player: Locked<Player>): Promise<void> {
	await Maps.stopTravel(player);
	const previousMapId = player.getPreviousMapId();
	const destinationId = player.getDestinationId();
	const newLink = previousMapId === null || destinationId === null
		? undefined
		: MapLinkDataController.instance.getLinkByLocations(previousMapId, destinationId);
	if (!newLink) {
		throw new Error("Failed to find map link for respawn");
	}

	await TravelTime.removeEffect(player, NumberChangeReason.RESPAWN);
	await Maps.startTravel(player, newLink, Date.now());
}

/**
 * What the player comes back to life with: the activity of the lethal outcome, or else the affection of their slot. It is
 * the one kept through the death, resuming now, which the affection of the lethal outcome may have merged with or prolonged
 */
function givenBackAlterationData(player: Player, lethal: LethalAlteration | null): Pick<CommandRespawnPacketRes, "alteration"> {
	if (lethal && !lethal.effect.isAffection()) {
		return {
			alteration: {
				effectId: lethal.effect.id,
				duration: TravelTime.getEffectDuration(lethal.effect, lethal.lostTime)
			}
		};
	}
	const affection = player.getAffection();
	return affection
		? {
			alteration: {
				effectId: affection.id,
				duration: Math.ceil(millisecondsToMinutes(player.affectionRemainingTime()))
			}
		}
		: {};
}

function buildRespawnPacket(player: Locked<Player>, cost: RespawnCost, alteration: LethalAlteration | null): CommandRespawnPacketRes {
	return makePacket(CommandRespawnPacketRes, {
		...chargesOf(cost),
		health: player.getHealth(),
		maxHealth: player.getMaxHealth(),
		restedHealth: cost.restedHealth,
		...givenBackAlterationData(player, alteration)
	});
}

function matchesPreview(player: Player, cost: RespawnCost, preview: ReactionCollectorRespawnData): boolean {
	if (getFullRecoveryDate(player)?.valueOf() !== preview.fullRecoveryAt || cost.health < preview.health) {
		return false;
	}
	const charges = chargesOf(cost);
	return (Object.keys(charges) as (keyof RespawnCharges)[]).every(key => charges[key] === preview[key]);
}

/**
 * Bring a dead player back to life. Runs under the lock of the player and its missions: the death is checked on the
 * locked row, so that two simultaneous /respawn bill the player once
 * @param player
 * @param response
 * @param preview - Recheck the quote under lock, allowing the player to recover more health while choosing
 */
export async function respawnUnderLock(player: Locked<Player>, response: CrowniclesPacket[], preview?: ReactionCollectorRespawnData): Promise<void> {
	if (!player.isDead()) {
		response.push(makePacket(CommandRespawnErrorAlreadyAlive, {}));
		return;
	}
	const date = new Date();
	const cost = await getRespawnCost(player, date);
	if (preview && !matchesPreview(player, cost, preview)) {
		response.push(makePacket(CommandRespawnWaitPacketRes, {
			fullRecoveryAt: preview.fullRecoveryAt, quoteChanged: true
		}));
		return;
	}
	await bufferUntilCommit(response, async packets => {
		await resumeAffectionUnderLock(player, date);
		await payRespawnCostUnderLock(player, cost, packets);
		await restartTravelUnderLock(player);
		const alteration = await reapplyLethalAlterationUnderLock(player, packets);
		await PlayerSmallEvents.removeSmallEventsOfPlayer(player.id);
		packets.push(buildRespawnPacket(player, cost, alteration));
	});

	const { keycloakId } = player;
	scheduleAfterCommit(() => crowniclesInstance.logsDatabase.logRespawn(keycloakId, chargesOf(cost)),
		error => CrowniclesLogger.errorWithObj("Failed to log respawn", error));
}

/**
 * Bring a dead player back to life (/respawn)
 * @param player
 * @param response
 * @param preview - The cost shown to the player
 */
export async function respawnPlayer(player: Player, response: CrowniclesPacket[], preview?: ReactionCollectorRespawnData): Promise<void> {
	await withLockedPlayerAndMissions(player.id, lockedPlayer => respawnUnderLock(lockedPlayer, response, preview));
}
