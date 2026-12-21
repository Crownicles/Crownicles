import { InventorySlots } from "../database/game/models/InventorySlot";
import { Player } from "../database/game/models/Player";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorCityData,
	ReactionCollectorInnMealReaction,
	ReactionCollectorInnRoomReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	CommandReportEatInnMealCooldownRes,
	CommandReportEatInnMealRes,
	CommandReportNotEnoughMoneyRes,
	CommandReportSleepRoomRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import { logAfterCommit } from "../database/logs/logAfterCommit";
import { MissionsController } from "../missions/MissionsController";
import { cureAffectionUnderLock } from "../alterations/PlayerAlterations";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { catchUpSleepOrRefuseBedUnderLock } from "./ReportCatchUpSleepService";
import { getCatchUpSleepMinutes } from "../alterations/ActivityExits";
import { applyAffectionToHealthChange } from "../alterations/AffectionHealth";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { City } from "../../data/City";

type CityRestData = Pick<ReactionCollectorCityData, "inns" | "nextBedAvailableAt" | "nextMealAvailableAt" | "homeBedHealthGain" | "catchUpSleepMinutes">;
type CityLodging = {
	home: ReactionCollectorCityData["home"];
	weaponEnchantmentId: string | null;
};

function bedHealingPreview(player: Player, weaponEnchantmentId: string | null, date: Date): (amount: number) => number {
	const current = player.getAffection(date);
	const cured = current?.isCuredBy(ALTERATION_REMEDIES.BED);
	const remaining = current?.partialCureOf(ALTERATION_REMEDIES.BED);

	// Both beds cure before healing. A partial cure also clears inherited effects.
	const afterCure = remaining
		? {
			id: remaining.id, effects: remaining.effects
		}
		: null;
	const affection = cured ? afterCure : player.getAffectionOfHealthChange(weaponEnchantmentId);
	const health = player.getHealth();
	const maxHealth = player.getMaxHealth();
	return amount => Math.min(maxHealth - health, applyAffectionToHealthChange({
		amount, health, maxHealth, affection, reason: NumberChangeReason.INN_ROOM
	}).amount);
}

export function buildCityRestData(player: Player, city: City, lodging: CityLodging, date: Date): CityRestData {
	const catchUpSleepMinutes = getCatchUpSleepMinutes(player, date);
	const nextBed = getNextBedAvailableAt(player.lastBedUsedAt, date);
	const nextMeal = player.lastMealAt && player.nextMealAvailableAt();
	const gain = bedHealingPreview(player, lodging.weaponEnchantmentId, date);
	const owned = lodging.home.owned;
	return {
		...catchUpSleepMinutes ? { catchUpSleepMinutes } : {},
		...nextBed && !catchUpSleepMinutes ? { nextBedAvailableAt: asMilliseconds(nextBed) } : {},
		...nextMeal && nextMeal > date.valueOf() ? { nextMealAvailableAt: asMilliseconds(nextMeal) } : {},
		...owned ? { homeBedHealthGain: gain(owned.features.bedHealthRegeneration) } : {},
		inns: city.inns.map(inn => ({
			innId: inn.id,
			meals: city.getTodayInnMeals(inn, date).map(meal => ({
				mealId: meal.id,
				price: meal.price,
				energy: meal.energy
			})),
			rooms: inn.rooms.map(room => ({
				roomId: room.id,
				price: room.price,
				health: room.health,
				healthGain: gain(room.health)
			}))
		}))
	};
}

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

		await lockedPlayer.spendMoney({
			response,
			amount: reaction.meal.price,
			reason: NumberChangeReason.INN_MEAL
		});
		const energyBefore = lockedPlayer.getCumulativeEnergy(playerActiveObjects);
		lockedPlayer.addEnergy(reaction.meal.energy, NumberChangeReason.INN_MEAL, playerActiveObjects);
		const energyGained = lockedPlayer.getCumulativeEnergy(playerActiveObjects) - energyBefore;
		lockedPlayer.eatMeal();
		await lockedPlayer.save();
		response.push(makePacket(CommandReportEatInnMealRes, {
			energy: energyGained,
			moneySpent: reaction.meal.price
		}));
		await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.MEAL, {
			response,
			notify: true
		});

		const cityId = lockedPlayer.getCurrentCityId();
		if (cityId) {
			const meal = {
				keycloakId: lockedPlayer.keycloakId,
				cityId,
				innId: reaction.innId,
				mealId: reaction.meal.mealId,
				price: reaction.meal.price,
				energyGained,
				energyBefore
			};
			logAfterCommit(logs => logs.logInnMeal(meal));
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
 * What renting an inn room gave the player
 */
const INN_ROOM_USES = {
	// Nothing: not enough money, or the beds are on cooldown
	NONE: "none",

	// A night, curing what a bed cures and giving the health of the room
	NIGHT: "night",

	// A tired player during the cooldown of the beds only caught up their sleep
	CATCH_UP_SLEEP: "catchUpSleep"
} as const;

type InnRoomUse = typeof INN_ROOM_USES[keyof typeof INN_ROOM_USES];

/**
 * A night in an inn room: it cures what a bed cures, then gives the health of the room for its price
 * @param lockedPlayer
 * @param reaction - The room rented
 * @param night - When the night starts and the packets of the reaction
 */
async function sleepInInnRoomUnderLock(
	lockedPlayer: Locked<Player>,
	reaction: ReactionCollectorInnRoomReaction,
	night: {
		now: Date;
		response: CrowniclesPacket[];
	}
): Promise<void> {
	const {
		now, response
	} = night;

	// The night cures before the health is recovered: a cured player recovers it in full
	await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.BED, {
		response,
		notify: true
	});
	const healthBefore = lockedPlayer.getHealth();
	const { applied } = await lockedPlayer.addHealth({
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
		health: applied,
		moneySpent: reaction.room.price
	}));

	const cityId = lockedPlayer.getCurrentCityId();
	if (cityId) {
		const room = {
			keycloakId: lockedPlayer.keycloakId,
			cityId,
			innId: reaction.innId,
			roomId: reaction.room.roomId,
			price: reaction.room.price,
			healthGained: applied,
			healthBefore
		};
		logAfterCommit(logs => logs.logInnRoom(room));
	}
}

/**
 * Rent an inn room: refused without the money, and during the cooldown of the beds a tired player only catches up
 * their sleep
 * @param lockedPlayer
 * @param reaction - The room rented
 * @param response
 */
async function rentInnRoomUnderLock(
	lockedPlayer: Locked<Player>,
	reaction: ReactionCollectorInnRoomReaction,
	response: CrowniclesPacket[]
): Promise<InnRoomUse> {
	if (reaction.room.price > lockedPlayer.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: reaction.room.price - lockedPlayer.money }));
		return INN_ROOM_USES.NONE;
	}

	const now = new Date();
	const nextBedAvailableAt = getNextBedAvailableAt(lockedPlayer.lastBedUsedAt, now);
	if (nextBedAvailableAt !== null) {
		const caughtUp = await catchUpSleepOrRefuseBedUnderLock(lockedPlayer, {
			response,
			nextBedAvailableAt,
			reason: NumberChangeReason.INN_ROOM,
			price: reaction.room.price
		});
		return caughtUp ? INN_ROOM_USES.CATCH_UP_SLEEP : INN_ROOM_USES.NONE;
	}

	await sleepInInnRoomUnderLock(lockedPlayer, reaction, {
		now,
		response
	});
	return INN_ROOM_USES.NIGHT;
}

/**
 * The missions of a night at the inn: sleeping there counts even when only catching up the sleep, healing in a bed
 * only for a whole night
 * @param player
 * @param roomUse
 * @param response
 */
async function updateInnRoomMissions(player: Player, roomUse: InnRoomUse, response: CrowniclesPacket[]): Promise<void> {
	if (roomUse !== INN_ROOM_USES.NONE) {
		await MissionsController.update(player, response, { missionId: "sleepInInn" });
	}
	if (roomUse === INN_ROOM_USES.NIGHT) {
		await MissionsController.update(player, response, { missionId: "healInBed" });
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

	const roomUse = await withLockedPlayerAndMissions(player.id, lockedPlayer => rentInnRoomUnderLock(lockedPlayer, reaction, response));

	/*
	 * Trigger the mission updates only after the Player row lock is released:
	 * `MissionsController.update` locks `player_missions_info` then `players`,
	 * which would invert the already-held `players` lock and risk a deadlock.
	 */
	await updateInnRoomMissions(player, roomUse, response);
}
