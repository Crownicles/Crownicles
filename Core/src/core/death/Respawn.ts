import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	CommandRespawnErrorAlreadyAlive, CommandRespawnPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	getDebtCap, getRespawnHealth, getRespawnScoreLoss, settleRepairBill
} from "../../../../Lib/src/utils/RespawnUtils";
import { RepairBillSettlement } from "../../../../Lib/src/types/RepairBill";
import { getDeathRepairBill } from "./RepairBill";
import {
	LethalAlteration, reapplyLethalAlterationUnderLock
} from "./LethalAlteration";
import { Maps } from "../maps/Maps";
import { MapLinkDataController } from "../../data/MapLink";
import { TravelTime } from "../maps/TravelTime";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { crowniclesInstance } from "../../app";

/**
 * What a /respawn costs the dead player, computed before anything changes
 */
type RespawnCost = {
	lostScore: number;
	repairBill: number;
	settlement: RepairBillSettlement;
};

async function getRespawnCost(player: Locked<Player>): Promise<RespawnCost> {
	const repairBill = await getDeathRepairBill(player);
	return {
		lostScore: getRespawnScoreLoss(player.score, player.level),
		repairBill,
		settlement: settleRepairBill(repairBill, {
			money: player.money,
			debt: player.debt,
			debtCap: getDebtCap(player.level)
		})
	};
}

/**
 * Give back a share of the health and take the score and the repair bill: the money carried pays first, the rest is owed at the notary
 */
async function payRespawnCostUnderLock(player: Locked<Player>, cost: RespawnCost, response: CrowniclesPacket[]): Promise<void> {
	await player.addHealth({
		amount: Math.max(0, getRespawnHealth(player.getMaxHealth()) - player.getHealthValue()),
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

function buildRespawnPacket(player: Locked<Player>, cost: RespawnCost, alteration: LethalAlteration | null): CommandRespawnPacketRes {
	return makePacket(CommandRespawnPacketRes, {
		lostScore: cost.lostScore,
		health: player.getHealth(),
		maxHealth: player.getMaxHealth(),
		repairBill: cost.repairBill,
		paidMoney: cost.settlement.paid,
		debtAdded: cost.settlement.debtAdded,
		debtErased: cost.settlement.debtErased,
		debt: cost.settlement.debt,
		...alteration
			? {
				alteration: {
					effectId: alteration.effect.id,
					duration: TravelTime.getEffectDuration(alteration.effect, alteration.lostTime)
				}
			}
			: {}
	});
}

/**
 * Bring a dead player back to life. Runs under the lock of the player and its missions: the death is checked on the
 * locked row, so that two simultaneous /respawn bill the player once
 * @param player
 * @param response
 */
export async function respawnUnderLock(player: Locked<Player>, response: CrowniclesPacket[]): Promise<void> {
	if (!player.isDead()) {
		response.push(makePacket(CommandRespawnErrorAlreadyAlive, {}));
		return;
	}
	const cost = await getRespawnCost(player);
	await payRespawnCostUnderLock(player, cost, response);
	await restartTravelUnderLock(player);
	const alteration = await reapplyLethalAlterationUnderLock(player, response);
	await PlayerSmallEvents.removeSmallEventsOfPlayer(player.id);

	crowniclesInstance.logsDatabase.logRespawn(player.keycloakId, {
		lostScore: cost.lostScore,
		repairBill: cost.repairBill,
		paidMoney: cost.settlement.paid,
		debtAdded: cost.settlement.debtAdded,
		debtErased: cost.settlement.debtErased,
		debt: cost.settlement.debt
	}).then();
	response.push(buildRespawnPacket(player, cost, alteration));
}

/**
 * Bring a dead player back to life (/respawn)
 * @param player
 * @param response
 */
export async function respawnPlayer(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerAndMissions(player.id, lockedPlayer => respawnUnderLock(lockedPlayer, response));
}
