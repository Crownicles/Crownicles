import { Player } from "../database/game/models/Player";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import { logAfterCommit } from "../database/logs/logAfterCommit";
import { City } from "../../data/City";
import {
	Home, Homes
} from "../database/game/models/Home";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import { HomeFeatures } from "../../../../Lib/src/types/HomeFeatures";
import {
	ReactionCollectorCityData
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBuyHomeRes,
	CommandReportCityOfferChangedRes,
	CommandReportHomeBedAlreadyFullRes,
	CommandReportHomeBedRes,
	CommandReportMoveHomeRes,
	CommandReportNotEnoughMoneyRes,
	CommandReportUpgradeHomeRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	LockKey, Locked, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import {
	Apartment, Apartments
} from "../database/game/models/Apartment";
import { crowniclesInstance } from "../../app";
import { MissionsController } from "../missions/MissionsController";
import { rescheduleGardenNotificationsUnderLock } from "../bot/GardenNotifications";
import type {
	HomeBedUseLogParams,
	HomeMoveLogParams,
	HomePurchaseLogParams,
	HomeUpgradeLogParams
} from "../database/logs/LogsCityLogger";
import { cureAffectionUnderLock } from "../alterations/PlayerAlterations";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { catchUpSleepOrRefuseBedUnderLock } from "./ReportCatchUpSleepService";

/**
 * Any entity that can participate in a home-related row lock.
 */
type HomeLockable = Home | Player | Apartment | PlayerMissionsInfo;

/**
 * The entities extracted from the move-home lock, in the same order the keys
 * were declared.
 */
type MoveHomeLockedEntities = {
	lockedHome: Home;
	lockedPlayer: Player;
	lockedSourceApartment: Apartment | null;
	lockedDestinationApartment: Apartment | null;
};

/**
 * Pre-computed context needed to run the move-home critical section.
 */
type MoveHomeLockContext = {
	sourceApartment: Apartment | null;
	destinationApartment: Apartment | null;
	lockKeys: LockKey<HomeLockable>[];
	unpack: (entities: readonly HomeLockable[]) => MoveHomeLockedEntities;
};

function logHomePurchase(params: HomePurchaseLogParams | null): void {
	if (params === null) {
		return;
	}
	crowniclesInstance?.logsDatabase.logHomePurchase(params).then();
}

function logHomeUpgrade(params: HomeUpgradeLogParams | null): void {
	if (params === null) {
		return;
	}
	crowniclesInstance?.logsDatabase.logHomeUpgrade(params).then();
}

function logHomeMove(params: HomeMoveLogParams | null): void {
	if (params === null) {
		return;
	}
	crowniclesInstance?.logsDatabase.logHomeMove(params).then();
}

function logHomeBedUse(params: HomeBedUseLogParams | null): void {
	if (params === null) {
		return;
	}
	logAfterCommit(logs => logs.logHomeBedUse(params));
}

/**
 * Run the locked buy-home critical section: re-validate that the player still
 * has no home and the wallet against the freshly-locked player, spend the money,
 * create the home, reset the rent clock of the apartment that becomes rented, and
 * return the purchase log params (or null when the buy is aborted).
 *
 * The player has no home row to lock yet: the Player lock serialises the buys, so
 * the home bought by a previous confirmation is visible here.
 */
async function runBuyHomeUnderLock(params: {
	lockedEntities: readonly HomeLockable[];
	hasApartment: boolean;
	city: City;
	newPrice: number;
	response: CrowniclesPacket[];
}): Promise<HomePurchaseLogParams | null> {
	const {
		lockedEntities, hasApartment, city, newPrice, response
	} = params;
	const lockedPlayer = lockedEntities[0] as Player;
	const lockedApartment = hasApartment ? lockedEntities[1] as Apartment : null;

	if (await Homes.getOfPlayer(lockedPlayer.id)) {
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
		return null;
	}

	// Re-validate against the freshly-locked row.
	if (newPrice > lockedPlayer.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: newPrice - lockedPlayer.money }));
		return null;
	}

	await lockedPlayer.spendMoney({
		response,
		amount: newPrice,
		reason: NumberChangeReason.BUY_HOME
	});
	await Home.create({
		ownerId: lockedPlayer.id,
		cityId: city.id,
		level: HomeLevel.getInitialLevel().level
	});
	if (lockedApartment) {
		lockedApartment.lastRentClaimedAt = new Date();
		await lockedApartment.save();
	}
	await lockedPlayer.save();

	response.push(makePacket(CommandReportBuyHomeRes, {
		cost: newPrice,
		level: HomeLevel.getInitialLevel().level
	}));

	return {
		keycloakId: lockedPlayer.keycloakId,
		cityId: city.id,
		price: newPrice
	};
}

/**
 * Handle buy home reaction — player purchases a new home in the city
 *
 * Concurrency: the read-validate-spend sequence on `player.money`
 * runs inside a Player + PlayerMissionsInfo lock. The home creation happens inside
 * the same transaction (via CLS propagation) so a partial failure
 * after spending money rolls everything back atomically.
 */
export async function handleBuyHomeReaction(player: Player, city: City, data: ReactionCollectorCityData, response: CrowniclesPacket[]): Promise<void> {
	if (!data.home.manage?.newPrice) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to buy a home in city ${city.id} but no home is available to buy. It shouldn't happen because the player must not be able to switch while in the collector.`);
		return;
	}
	if (data.home.manage.newPrice > player.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: data.home.manage.newPrice - player.money }));
		return;
	}

	const newPrice = data.home.manage.newPrice;

	// If the player already owns an apartment in this city, it transitions to rented; reset its accrual.
	const apartmentInCity = await Apartments.getOfPlayerInCity(player.id, city.id);

	await PlayerMissionsInfos.getOfPlayer(player.id);
	const apartmentLockKeys = apartmentInCity ? [Apartment.lockKey(apartmentInCity.id)] : [];
	const logParams = await withLockedEntities(
		[
			Player.lockKey(player.id),
			...apartmentLockKeys,
			PlayerMissionsInfo.lockKey(player.id)
		] as const,
		lockedEntities => runBuyHomeUnderLock({
			lockedEntities,
			hasApartment: apartmentInCity !== null,
			city,
			newPrice,
			response
		})
	);
	logHomePurchase(logParams);
	if (logParams) {
		await MissionsController.update(player, response, { missionId: "buyHome" });
	}
}

/**
 * The upgrade of the locked home, provided it is still the one the menu priced:
 * a confirmation queued behind another upgrade, or a menu opened before the home
 * changed, must not buy the following level at the price of the displayed one.
 * Each level of a city has its own price, so the price identifies the level.
 */
function getDisplayedUpgradeUnderLock(lockedHome: Locked<Home>, lockedPlayer: Locked<Player>, city: City, upgradePrice: number): HomeLevel | null {
	const currentLevel = lockedHome.getLevel();
	const nextLevel = currentLevel ? HomeLevel.getNextUpgrade(currentLevel, lockedPlayer.level) : null;
	if (!nextLevel || city.getHomeLevelPrice(nextLevel) !== upgradePrice) {
		return null;
	}
	return nextLevel;
}

/**
 * Run the locked upgrade-home critical section: re-validate the home city, the
 * displayed upgrade and the wallet against the freshly-locked rows, bump the home
 * level, spend the money, and return the upgrade log params (or null when the
 * upgrade is aborted).
 */
async function runUpgradeHomeUnderLock(params: {
	lockedHome: Locked<Home>;
	lockedPlayer: Locked<Player>;
	city: City;
	upgradePrice: number;
	response: CrowniclesPacket[];
}): Promise<HomeUpgradeLogParams | null> {
	const {
		lockedHome, lockedPlayer, city, upgradePrice, response
	} = params;

	/*
	 * Re-validate against the freshly-locked rows. The home
	 * could have been moved/deleted by a concurrent reaction,
	 * or the player could have spent the money elsewhere.
	 */
	if (lockedHome.cityId !== city.id) {
		CrowniclesLogger.error(`Player ${lockedPlayer.keycloakId} home was moved to a different city before the upgrade lock was acquired.`);
		return null;
	}
	const newLevel = getDisplayedUpgradeUnderLock(lockedHome, lockedPlayer, city, upgradePrice);
	if (!newLevel) {
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
		return null;
	}
	if (upgradePrice > lockedPlayer.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: upgradePrice - lockedPlayer.money }));
		return null;
	}

	const oldLevel = lockedHome.level;
	lockedHome.level = newLevel.level;

	/*
	 * Note: inventory bonus is now calculated dynamically based on home level,
	 * so we no longer modify InventoryInfo during upgrades
	 */

	await lockedPlayer.spendMoney({
		response,
		amount: upgradePrice,
		reason: NumberChangeReason.UPGRADE_HOME
	});

	await Promise.all([
		lockedHome.save(),
		lockedPlayer.save()
	]);

	// A better earth quality shortens the growth of the plants already in the garden
	await rescheduleGardenNotificationsUnderLock(lockedPlayer, lockedHome);

	response.push(makePacket(CommandReportUpgradeHomeRes, {
		cost: upgradePrice,
		level: newLevel.level
	}));

	return {
		keycloakId: lockedPlayer.keycloakId,
		cityId: city.id,
		fromLevel: oldLevel,
		toLevel: newLevel.level,
		price: upgradePrice
	};
}

/**
 * Handle upgrade home reaction — player upgrades their home level
 *
 * Concurrency: holds row locks on both the Player wallet AND the Home
 * row so a concurrent move-home, upgrade-home, or buy-home cannot
 * conflict on the same `home` row while we mutate `home.level`.
 */
export async function handleUpgradeHomeReaction(player: Player, city: City, data: ReactionCollectorCityData, response: CrowniclesPacket[]): Promise<void> {
	if (!data.home.manage?.upgrade) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to upgrade a home in city ${city.id} but no upgrade is available. It shouldn't happen because the player must not be able to switch while in the collector.`);
		return;
	}

	if (data.home.manage.upgrade.price > player.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: data.home.manage.upgrade.price - player.money }));
		return;
	}

	const home = await Homes.getOfPlayer(player.id);

	if (!home || home.cityId !== city.id) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to upgrade a home he doesn't own in city ${city.id}. It shouldn't happen because the player must not be able to switch while in the collector.`);
		return;
	}

	const upgradePrice = data.home.manage.upgrade.price;
	await PlayerMissionsInfos.getOfPlayer(player.id);
	const logParams = await withLockedEntities(
		[
			Home.lockKey(home.id),
			Player.lockKey(player.id),
			PlayerMissionsInfo.lockKey(player.id)
		] as const,
		([lockedHome, lockedPlayer]) => runUpgradeHomeUnderLock({
			lockedHome,
			lockedPlayer,
			city,
			upgradePrice,
			response
		})
	);
	logHomeUpgrade(logParams);
	if (logParams) {
		await MissionsController.update(player, response, {
			missionId: "upgradeHomeLevel",
			params: { homeLevel: logParams.toLevel }
		});
	}
}

/**
 * Compute how much accumulated rent (if any) should be credited against the
 * move price for the source apartment. Below {@link HomeConstants.MIN_RENT_TO_CLAIM}
 * the rent is forfeited; above the move price the surplus is forfeited too.
 */
function computeMoveRentApplied(sourceApartment: Apartment | null, movePrice: number): number {
	if (!sourceApartment) {
		return 0;
	}
	const accumulated = sourceApartment.getAccumulatedRent();
	if (accumulated < HomeConstants.MIN_RENT_TO_CLAIM) {
		return 0;
	}
	return Math.min(accumulated, movePrice);
}

/**
 * Reset the source apartment's rent accrual timestamp on move-home so the
 * unrented period (after the player leaves) doesn't accumulate rent. The
 * pending save is appended to `saves` so it can be awaited together with the
 * other writes via `Promise.all`.
 */
function resetSourceApartmentRentClock(
	sourceApartment: Apartment,
	now: Date,
	saves: Promise<unknown>[]
): void {
	sourceApartment.lastRentClaimedAt = now;
	saves.push(sourceApartment.save());
}

/**
 * Apply move-home rent logic under lock: if the player owns an apartment in
 * their current home city (the one being left), its accumulated rent is
 * credited against the move price. Below {@link HomeConstants.MIN_RENT_TO_CLAIM}
 * the rent is forfeited. Above the move price the surplus is forfeited too.
 *
 * Apartments transitioning between rented/unrented state have their
 * `lastRentClaimedAt` reset so unrented periods never accrue rent.
 */
async function applyMoveHomeUnderLock(params: {
	lockedHome: Locked<Home>;
	lockedPlayer: Locked<Player>;
	sourceCityId: string;
	sourceApartment: Apartment | null;
	destinationApartment: Apartment | null;
	destinationCityId: string;
	movePrice: number;
	response: CrowniclesPacket[];
}): Promise<{
	effectivePrice: number; rentApplied: number;
} | null> {
	const {
		lockedHome, lockedPlayer, sourceCityId, sourceApartment, destinationApartment, destinationCityId, movePrice, response
	} = params;

	if (lockedHome.cityId !== sourceCityId) {
		// Another concurrent move slipped through; abort silently — the caller's snapshot is stale.
		CrowniclesLogger.error(`Player ${lockedPlayer.keycloakId} home was moved to a different city before the move-home lock was acquired.`);
		return null;
	}

	const rentApplied = computeMoveRentApplied(sourceApartment, movePrice);
	const effectivePrice = movePrice - rentApplied;
	if (effectivePrice > lockedPlayer.money) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: effectivePrice - lockedPlayer.money }));
		return null;
	}

	lockedHome.cityId = destinationCityId;

	const now = new Date();
	const saves: Promise<unknown>[] = [lockedHome.save()];

	if (sourceApartment) {
		resetSourceApartmentRentClock(sourceApartment, now, saves);
	}

	if (destinationApartment) {
		// Destination apartment becomes rented now — clear any accrual from unrented period.
		destinationApartment.lastRentClaimedAt = now;
		saves.push(destinationApartment.save());
	}

	/*
	 * Charge `effectivePrice` directly: the rent is a discount on the move price,
	 * not separate income. This keeps `spendMoney` missions/logs consistent with
	 * the cost the player sees in the response packet and avoids double-tracking
	 * (which would also conflict with the money blessing multiplier on addMoney).
	 */
	await lockedPlayer.spendMoney({
		response,
		amount: effectivePrice,
		reason: NumberChangeReason.MOVE_HOME
	});
	saves.push(lockedPlayer.save());

	await Promise.all(saves);

	return {
		effectivePrice, rentApplied
	};
}

/**
 * Load both apartments potentially involved in a move-home and pre-compute the
 * lock-key list (Home + Player + PlayerMissionsInfo + 0/1/2 apartments) needed by
 * `withLockedEntities`. The returned `unpack` helper extracts the typed
 * entities in the same order the keys were declared.
 */
async function prepareMoveHomeLockContext(
	playerId: number,
	homeId: number,
	sourceCityId: string,
	destinationCityId: string
): Promise<MoveHomeLockContext> {
	/*
	 * The apartment in the city the player is leaving is the one that was rented;
	 * the apartment in the destination city (if any) will become rented after the move.
	 * Both need to be locked so their `lastRentClaimedAt` can be reset atomically.
	 */
	const [sourceApartment, destinationApartment] = await Promise.all([
		Apartments.getOfPlayerInCity(playerId, sourceCityId),
		Apartments.getOfPlayerInCity(playerId, destinationCityId)
	]);

	const apartmentLockKeys = [
		...sourceApartment ? [Apartment.lockKey(sourceApartment.id)] : [],
		...destinationApartment ? [Apartment.lockKey(destinationApartment.id)] : []
	];
	const lockKeys = [
		Home.lockKey(homeId),
		Player.lockKey(playerId),
		...apartmentLockKeys,
		PlayerMissionsInfo.lockKey(playerId)
	];

	const unpack = (entities: readonly HomeLockable[]): MoveHomeLockedEntities => {
		let cursor = 2;
		return {
			lockedHome: entities[0] as Home,
			lockedPlayer: entities[1] as Player,
			lockedSourceApartment: sourceApartment ? entities[cursor++] as Apartment : null,
			lockedDestinationApartment: destinationApartment ? entities[cursor] as Apartment : null
		};
	};

	return {
		sourceApartment, destinationApartment, lockKeys, unpack
	};
}

/**
 * Handle move home reaction — player moves their home to a different city.
 *
 * Concurrency: locks the Home, the Player wallet and any apartment in
 * the source or destination city so rent claim and city transitions are
 * serialised against concurrent moves, buys and claims.
 */
export async function handleMoveHomeReaction(player: Player, city: City, data: ReactionCollectorCityData, response: CrowniclesPacket[]): Promise<void> {
	if (!data.home.manage?.movePrice) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to move a home to city ${city.id} but no home is available to move. It shouldn't happen because the player must not be able to switch while in the collector.`);
		return;
	}

	const home = await Homes.getOfPlayer(player.id);

	if (!home) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to move a home he doesn't own. It shouldn't happen because the player must not be able to switch while in the collector.`);
		return;
	}

	const movePrice = data.home.manage.movePrice;
	const sourceCityId = home.cityId;
	const destinationCityId = city.id;

	const lockContext = await prepareMoveHomeLockContext(player.id, home.id, sourceCityId, destinationCityId);

	await PlayerMissionsInfos.getOfPlayer(player.id);
	const logParams = await withLockedEntities(
		lockContext.lockKeys,
		async lockedEntities => {
			const {
				lockedHome, lockedPlayer, lockedSourceApartment, lockedDestinationApartment
			} = lockContext.unpack(lockedEntities);

			const result = await applyMoveHomeUnderLock({
				lockedHome,
				lockedPlayer,
				sourceCityId,
				sourceApartment: lockedSourceApartment,
				destinationApartment: lockedDestinationApartment,
				destinationCityId,
				movePrice,
				response
			});
			if (result === null) {
				return null;
			}
			response.push(makePacket(CommandReportMoveHomeRes, {
				cost: result.effectivePrice,
				level: lockedHome.level,
				...result.rentApplied > 0 ? { rentDeducted: result.rentApplied } : {}
			}));

			return {
				keycloakId: lockedPlayer.keycloakId,
				fromCityId: sourceCityId,
				toCityId: destinationCityId,
				basePrice: movePrice,
				rentApplied: result.rentApplied,
				effectivePrice: result.effectivePrice
			};
		}
	);
	logHomeMove(logParams);
}

/**
 * What resting in the home bed gave the player
 */
type HomeBedUse = {
	logParams: HomeBedUseLogParams | null;
	bedUsed: boolean;
};

const HOME_BED_NOT_USED: HomeBedUse = {
	logParams: null,
	bedUsed: false
};

/**
 * A night in the home bed: it cures what a bed cures, then gives the health of the bed
 * @param lockedPlayer
 * @param features - The features of the home the bed belongs to
 * @param night - When the night starts and the packets of the reaction
 */
async function sleepInHomeBedUnderLock(
	lockedPlayer: Locked<Player>,
	features: HomeFeatures,
	night: {
		now: Date;
		response: CrowniclesPacket[];
	}
): Promise<HomeBedUse> {
	const {
		now, response
	} = night;

	// The night cures before the health is recovered: a cured player recovers it in full
	await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.BED, {
		response,
		notify: true
	});
	const healthBefore = lockedPlayer.getHealth();
	const bedCityId = lockedPlayer.getCurrentCityId() ?? undefined;
	const { applied } = await lockedPlayer.addHealth({
		amount: features.bedHealthRegeneration,
		response,
		reason: NumberChangeReason.HOME_BED
	});
	lockedPlayer.lastBedUsedAt = now;
	await lockedPlayer.save();
	response.push(makePacket(CommandReportHomeBedRes, {
		health: applied
	}));

	if (!bedCityId) {
		return {
			logParams: null,
			bedUsed: true
		};
	}
	return {
		logParams: {
			keycloakId: lockedPlayer.keycloakId,
			cityId: bedCityId,
			healthGained: applied,
			healthBefore
		},
		bedUsed: true
	};
}

/**
 * Rest in the home bed: refused at full health unless the bed cures the affection of the player, and during the
 * cooldown of the beds a tired player only catches up their sleep
 * @param lockedPlayer
 * @param features - The features of the home the bed belongs to
 * @param response
 */
async function useHomeBedUnderLock(lockedPlayer: Locked<Player>, features: HomeFeatures, response: CrowniclesPacket[]): Promise<HomeBedUse> {
	const maxHealth = lockedPlayer.getMaxHealth();
	const bedCuresAffection = lockedPlayer.getAffection()?.isCuredBy(ALTERATION_REMEDIES.BED) ?? false;
	if (lockedPlayer.getHealth() >= maxHealth && !bedCuresAffection) {
		response.push(makePacket(CommandReportHomeBedAlreadyFullRes, {}));
		return HOME_BED_NOT_USED;
	}

	const now = new Date();
	const nextBedAvailableAt = getNextBedAvailableAt(lockedPlayer.lastBedUsedAt, now);
	if (nextBedAvailableAt !== null) {
		await catchUpSleepOrRefuseBedUnderLock(lockedPlayer, {
			response,
			nextBedAvailableAt,
			reason: NumberChangeReason.HOME_BED
		});
		return HOME_BED_NOT_USED;
	}

	return await sleepInHomeBedUnderLock(lockedPlayer, features, {
		now,
		response
	});
}

/**
 * Handle home bed reaction — player rests in their home bed to recover health.
 *
 * The bed no longer applies a SLEEPING effect (so the player can keep playing),
 * but is limited to one use per `BED_COOLDOWN_MS` window across all bed sources
 * (home bed, apartment bed, inn room). During that window, a tired player only
 * catches up the sleep they skipped.
 *
 * Concurrency: read-validate-update of `lastBedUsedAt` and `health` runs under
 * a Player row lock to prevent two parallel bed reactions from doubling the heal.
 */
export async function handleHomeBedReaction(
	player: Player,
	data: ReactionCollectorCityData,
	response: CrowniclesPacket[]
): Promise<void> {
	const homeData = data.home.owned;
	if (!homeData) {
		CrowniclesLogger.error(`Player ${player.keycloakId} tried to use home bed without owning a home.`);
		return;
	}

	const result = await withLockedPlayerAndMissions(player.id, lockedPlayer => useHomeBedUnderLock(lockedPlayer, homeData.features, response));
	logHomeBedUse(result.logParams);

	/*
	 * Trigger the mission update only after the Player row lock is released:
	 * `MissionsController.update` locks `player_missions_info` then `players`,
	 * which would invert the already-held `players` lock and risk a deadlock.
	 */
	if (result.bedUsed) {
		await MissionsController.update(player, response, { missionId: "healInBed" });
	}
}
