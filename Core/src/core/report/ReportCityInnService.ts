import { InventorySlots } from "../database/game/models/InventorySlot";
import { Player } from "../database/game/models/Player";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorInnMealReaction,
	ReactionCollectorInnRoomReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	CommandReportBedCooldownRes,
	CommandReportEatInnMealCooldownRes,
	CommandReportEatInnMealRes,
	CommandReportNotEnoughMoneyRes,
	CommandReportSleepRoomRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import { crowniclesInstance } from "../../app";
import { MissionsController } from "../missions/MissionsController";
import { cureAffectionUnderLock } from "../alterations/PlayerAlterations";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";

/**
 * Handle inn meal reaction — player eats a meal at an inn
 *
 * Concurrency: the read-validate-spend-save sequence on `player.money`
 * runs inside `withLockedPlayerAndMissions` so two concurrent meal purchases
 * cannot both pass the affordability check on the same stale snapshot
 * and cause a lost-update on the player's wallet.
 */
export async function handleInnMealReaction(
	player: Player,
	reaction: ReactionCollectorInnMealReaction,
	response: CrowniclesPacket[]
): Promise<void> {
	if (!player.canEat()) {
		response.push(makePacket(CommandReportEatInnMealCooldownRes, {
			nextAvailableAt: player.nextMealAvailableAt()
		}));
		return;
	}
	if (reaction.meal.price > player.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: reaction.meal.price - player.money }));
		return;
	}

	const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);

	const mealEaten = await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
		/*
		 * Re-validate against the freshly-locked row: a concurrent
		 * meal purchase, room rental, blacksmith spend, etc. may have
		 * drained the wallet between the outer fast-fail and the lock
		 * acquisition.
		 */
		if (!lockedPlayer.canEat()) {
			response.push(makePacket(CommandReportEatInnMealCooldownRes, {
				nextAvailableAt: lockedPlayer.nextMealAvailableAt()
			}));
			return false;
		}
		if (reaction.meal.price > lockedPlayer.money) {
			response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: reaction.meal.price - lockedPlayer.money }));
			return false;
		}

		const energyBefore = lockedPlayer.getCumulativeEnergy(playerActiveObjects);
		await lockedPlayer.spendMoney({
			response,
			amount: reaction.meal.price,
			reason: NumberChangeReason.INN_MEAL
		});
		lockedPlayer.addEnergy(reaction.meal.energy, NumberChangeReason.INN_MEAL, playerActiveObjects);
		lockedPlayer.eatMeal();
		await lockedPlayer.save();
		response.push(makePacket(CommandReportEatInnMealRes, {
			energy: reaction.meal.energy,
			moneySpent: reaction.meal.price
		}));
		await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.MEAL, {
			response,
			notify: true
		});

		const cityId = lockedPlayer.getCurrentCityId();
		if (cityId) {
			crowniclesInstance?.logsDatabase.logInnMeal({
				keycloakId: lockedPlayer.keycloakId,
				cityId,
				innId: reaction.innId,
				mealId: reaction.meal.mealId,
				price: reaction.meal.price,
				energyGained: reaction.meal.energy,
				energyBefore
			}).then();
		}
		return true;
	});

	/*
	 * Trigger the mission update only after the Player row lock is released:
	 * `MissionsController.update` locks `player_missions_info` then `players`,
	 * which would invert the already-held `players` lock and risk a deadlock.
	 */
	if (mealEaten) {
		await MissionsController.update(player, response, { missionId: "innMeal" });
	}
}

/**
 * Handle inn room reaction — player rents a room at an inn
 *
 * Concurrency: the read-validate-spend-save sequence on `player.money`
 * runs inside `withLockedPlayerAndMissions` to prevent lost-updates when two
 * room rentals (or a room + a meal) run concurrently for the same
 * player.
 */
export async function handleInnRoomReaction(
	player: Player,
	reaction: ReactionCollectorInnRoomReaction,
	response: CrowniclesPacket[]
): Promise<void> {
	if (reaction.room.price > player.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: reaction.room.price - player.money }));
		return;
	}

	const roomRented = await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
		if (reaction.room.price > lockedPlayer.money) {
			response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: reaction.room.price - lockedPlayer.money }));
			return false;
		}

		const now = new Date();
		const nextBedAvailableAt = getNextBedAvailableAt(lockedPlayer.lastBedUsedAt, now);
		if (nextBedAvailableAt !== null) {
			response.push(makePacket(CommandReportBedCooldownRes, {
				nextAvailableAt: nextBedAvailableAt
			}));
			return false;
		}

		// The night cures before the health is recovered: a cured player recovers it in full
		await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.BED, {
			response,
			notify: true
		});
		const healthBefore = lockedPlayer.getHealth();
		await lockedPlayer.addHealth({
			amount: reaction.room.health,
			response,
			reason: NumberChangeReason.INN_ROOM
		});
		await lockedPlayer.spendMoney({
			response,
			amount: reaction.room.price,
			reason: NumberChangeReason.INN_ROOM
		});
		lockedPlayer.lastBedUsedAt = now;
		await lockedPlayer.save();
		response.push(makePacket(CommandReportSleepRoomRes, {
			roomId: reaction.room.roomId,
			health: reaction.room.health,
			moneySpent: reaction.room.price
		}));

		const cityId = lockedPlayer.getCurrentCityId();
		if (cityId) {
			crowniclesInstance?.logsDatabase.logInnRoom({
				keycloakId: lockedPlayer.keycloakId,
				cityId,
				innId: reaction.innId,
				roomId: reaction.room.roomId,
				price: reaction.room.price,
				healthGained: reaction.room.health,
				healthBefore
			}).then();
		}
		return true;
	});

	/*
	 * Trigger the mission updates only after the Player row lock is released:
	 * `MissionsController.update` locks `player_missions_info` then `players`,
	 * which would invert the already-held `players` lock and risk a deadlock.
	 */
	if (roomRented) {
		await MissionsController.update(player, response, { missionId: "sleepInInn" });
		await MissionsController.update(player, response, { missionId: "healInBed" });
	}
}
