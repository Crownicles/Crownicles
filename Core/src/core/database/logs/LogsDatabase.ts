import { Database } from "../../../../../Lib/src/database/Database";
import { DatabaseConstants } from "../../../../../Lib/src/constants/DatabaseConstants";
import { LogsPlayersMoney } from "./models/LogsPlayersMoney";
import { LogsPlayers } from "./models/LogsPlayers";
import { findOrCreateLogsPlayer } from "./LogsPlayerResolver";
import { findOrCreateLogsGuild } from "./LogsGuildResolver";
import { LogsPlayersHealth } from "./models/LogsPlayersHealth";
import { LogsPlayersExperience } from "./models/LogsPlayersExperience";
import {
	Model, ModelStatic, Sequelize, Transaction
} from "sequelize";
import {
	CLS_TRANSACTION_KEY
} from "../../../../../Lib/src/locks/CLSNamespace";
import { LogsPlayersLevel } from "./models/LogsPlayersLevel";
import { LogsPlayersScore } from "./models/LogsPlayersScore";
import { LogsPlayersGems } from "./models/LogsPlayersGems";
import { LogsPlayersTokens } from "./models/LogsPlayersTokens";
import { LogsCommands } from "./models/LogsCommands";
import { LogsPlayersCommands } from "./models/LogsPlayersCommands";
import { LogsSmallEvents } from "./models/LogsSmallEvents";
import { LogsPlayersSmallEvents } from "./models/LogsPlayersSmallEvents";
import { LogsPossibilities } from "./models/LogsPossibilities";
import { LogsPlayersPossibilities } from "./models/LogsPlayersPossibilities";
import { LogsAlterations } from "./models/LogsAlterations";
import { LogsPlayersStandardAlterations } from "./models/LogsPlayersStandardAlterations";
import { LogsPlayersOccupiedAlterations } from "./models/LogsPlayersOccupiedAlterations";
import { LogsUnlocks } from "./models/LogsUnlocks";
import { LogsPlayersClassChanges } from "./models/LogsPlayersClassChanges";
import { LogsPlayersTravels } from "./models/LogsPlayersTravels";
import { LogsMapLinks } from "./models/LogsMapLinks";
import { LogsMissionsFailed } from "./models/LogsMissionsFailed";
import { LogsMissionsFinished } from "./models/LogsMissionsFinished";
import { LogsMissionsFound } from "./models/LogsMissionsFound";
import { LogsMissionsDailyFinished } from "./models/LogsMissionsDailyFinished";
import { LogsMissionsDaily } from "./models/LogsMissionsDaily";
import { LogsMissionsCampaignProgresses } from "./models/LogsMissionsCampaignProgresses";
import { LogsMissions } from "./models/LogsMissions";
import { LogsPlayers15BestTopweek } from "./models/LogsPlayers15BestTopweek";
import { LogsItemGainsArmor } from "./models/LogsItemsGainsArmor";
import { LogsItemGainsObject } from "./models/LogsItemsGainsObject";
import { LogsItemGainsPotion } from "./models/LogsItemsGainsPotion";
import { LogsItemGainsWeapon } from "./models/LogsItemsGainsWeapon";
import { LogsItemSellsArmor } from "./models/LogsItemsSellsArmor";
import { LogsItemSellsObject } from "./models/LogsItemsSellsObject";
import { LogsItemSellsPotion } from "./models/LogsItemsSellsPotion";
import { LogsItemSellsWeapon } from "./models/LogsItemsSellsWeapon";
import { LogsPlayersTimewarps } from "./models/LogsPlayersTimewarps";
import PetEntity from "../game/models/PetEntity";
import { LogsPetsNicknames } from "./models/LogsPetsNicknames";
import { LogsPetEntities } from "./models/LogsPetEntities";
import { Guild } from "../game/models/Guild";
import { LogsGuilds } from "./models/LogsGuilds";
import {
	Player, Players
} from "../game/models/Player";
import { LogsGuildsKicks } from "./models/LogsGuildsKicks";
import { LogsDailyPotions } from "./models/LogsDailyPotions";
import { LogsClassicalShopBuyouts } from "./models/LogsClassicalShopBuyouts";
import { LogsMissionShopBuyouts } from "./models/LogsMissionShopBuyouts";
import { LogsDailyTimeouts } from "./models/LogsDailyTimeouts";
import { LogsTopWeekEnd } from "./models/LogsTopWeekEnd";
import { GuildDailyConstants } from "../../../../../Lib/src/constants/GuildDailyConstants";
import { LogsGuildsDailies } from "./models/LogsGuildsDailies";
import { LogsPetsTransfers } from "./models/LogsPetsTransfers";
import { LogsGuildsLeaves } from "./models/LogsGuildsLeaves";
import { LogsGuildsDestroys } from "./models/LogsGuildsDestroys";
import { LogsGuildsEldersRemoves } from "./models/LogsGuildsEldersRemoves";
import { LogsGuildsChiefsChanges } from "./models/LogsGuildsChiefsChanges";
import { LogsPetsFrees } from "./models/LogsPetsFrees";
import { LogsFightsResults } from "./models/LogsFightsResults";
import { LogsFightsActionsUsed } from "./models/LogsFightsActionsUsed";
import { LogsFightsActions } from "./models/LogsFightsActions";
import { LogsGuildsCreations } from "./models/LogsGuildCreations";
import { LogsGuildsJoins } from "./models/LogsGuildJoins";
import { LogsGuildsExperiences } from "./models/LogsGuildsExperiences";
import { LogsGuildsLevels } from "./models/LogsGuildsLevels";
import { LogsGuildsDescriptionChanges } from "./models/LogsGuildsDescriptionChanges";
import { LogsGuildsEldersAdds } from "./models/LogsGuildsEldersAdds";
import { LogsPetsSells } from "./models/LogsPetsSells";
import { LogsPetsLovesChanges } from "./models/LogsPetsLovesChanges";
import { LogsGuildsFoodsChanges } from "./models/LogsGuildsFoodsChanges";
import { LogsGuildsNewPets } from "./models/LogsGuildsNewPets";
import { LogsPlayersNewPets } from "./models/LogsPlayersNewPets";
import { LogsPlayersDailies } from "./models/LogsPlayersDailies";
import {
	NumberChangeReason, ShopItemType
} from "../../../../../Lib/src/constants/LogsConstants";
import {
	dateToLogs, getDateLogs
} from "../../../../../Lib/src/utils/TimeUtils";
import { LogsPlayersGloryPoints } from "./models/LogsPlayersGloryPoints";
import { LogsPlayers15BestSeason } from "./models/LogsPlayers15BestSeason";
import { LogsSeasonEnd } from "./models/LogsSeasonEnd";
import { LogsPlayerLeagueReward } from "./models/LogsPlayerLeagueReward";
import { LogsPlayersEnergy } from "./models/LogsPlayersEnergy";
import { LogsGuildsPoints } from "./models/LogsGuildsPoints";
import {
	LogsPveFightsResults, PVE_FIGHT_WINNER
} from "./models/LogsPveFightsResults";
import { LogsPveFightsActionsUsed } from "./models/LogsPveFightsActionsUsed";
import { LogsPlayersRage } from "./models/LogsPlayersRage";
import { GenericItem } from "../../../data/GenericItem";
import { MapLink } from "../../../data/MapLink";
import { FightController } from "../../fights/FightController";
import { PlayerFighter } from "../../fights/fighter/PlayerFighter";
import { PlayerBaseFighter } from "../../fights/fighter/PlayerBaseFighter";
import { MonsterFighter } from "../../fights/fighter/MonsterFighter";
import type { KingGuardFighter } from "../../fights/fighter/KingGuardFighter";
import type { Fighter } from "../../fights/fighter/Fighter";
import {
	LoggedFighterAffection, toLoggedStartingState
} from "./LogsFightAffections";
import type { KingGuardRatingChange } from "../../fights/kingGuards/KingGuardRating";
import {
	KING_GUARD_FIGHT_WINNER, LogsKingGuardFightsResults
} from "./models/LogsKingGuardFightsResults";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { getDatabaseConfiguration } from "../../bot/CrowniclesConfig";
import { botConfig } from "../../../bootstrap";
import { GuildLikeType } from "../../types/GuildLikeType";
import { LogsCommandOrigins } from "./models/LogsCommandOrigins";
import { LogsCommandSubOrigins } from "./models/LogsCommandSubOrigins";
import { ReactionCollectorReactPacket } from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { LogsPlayersTeleportations } from "./models/LogsPlayersTeleportations";
import {
	LogsExpeditionLogger, ExpeditionCompleteLogInput, ExpeditionLogIdentifier
} from "./LogsExpeditionLogger";
import {
	LogsBlessingLogger, BlessingActivationParams, BlessingContributionParams
} from "./LogsBlessingLogger";
import {
	LogsCityLogger,
	InnMealLogParams,
	InnRoomLogParams,
	BlacksmithUpgradeLogParams,
	BlacksmithEnchantmentTransferLogParams,
	ScrapDealerRecycleLogParams,
	EnchanterUseLogParams,
	EnchanterDisenchantLogParams,
	HomePurchaseLogParams,
	HomeUpgradeLogParams,
	HomeMoveLogParams,
	HomeBedUseLogParams,
	ApartmentPurchaseLogParams,
	ApartmentRentClaimLogParams,
	GuildDomainPurchaseLogParams,
	GuildDomainUpgradeLogParams,
	GuildTreasuryDepositLogParams,
	GuildFoodShopBuyLogParams,
	CookingUseLogParams,
	GardenActionLogParams,
	CityVisitLogParams
} from "./LogsCityLogger";
import { transactionBelongsToSequelize } from "./LogsForeignTransactionGuard";
import { MapCache } from "../../maps/MapCache";

/**
 * Data structure for expedition log entries
 */
export interface ExpeditionLogData {
	mapLocationId: number;
	locationType: string;
	action: string;
	durationMinutes: number;
	foodConsumed: number;
	rewardIndex: number;
	success: boolean;
	money: number | null;
	experience: number | null;
	points: number | null;
	tokens: number | null;
	cloneTalismanFound: boolean | null;
	loveChange: number;
}

/**
 * Parameters for logging expedition start
 */
export interface ExpeditionStartParams {
	mapLocationId: number;
	locationType: string;
	durationMinutes: number;
	foodConsumed: number;
	rewardIndex: number;
}

/**
 * Parameters for logging expedition completion
 */
export interface ExpeditionCompleteParams {
	mapLocationId: number;
	locationType: string;
	durationMinutes: number;
	foodConsumed: number;
	rewardIndex: number;
	success: boolean;
}

/**
 * Rewards from expedition completion
 */
export interface ExpeditionRewards {
	money?: number;
	experience?: number;
	points?: number;
	tokens?: number;
	cloneTalismanFound?: boolean;
}

/**
 * Parameters for logging expedition recall
 */
export interface ExpeditionRecallParams extends ExpeditionStartParams {
	loveChange: number;
}

/**
 * The outcome of a big event a player got, as it is logged
 */
export interface LoggedBigEventOutcome {
	id: string;

	/**
	 * Key of the intro variant the outcome leaves for the next time the player gets the event
	 */
	introVariant?: string;
}
import { LogsPlayersKarma } from "./models/LogsPlayersKarma";
import { LogsRespawns } from "./models/LogsRespawns";
import { LogsDebtRepayments } from "./models/LogsDebtRepayments";

/**
 * What a /respawn cost the player: the score lost and the repair bill, paid with the money carried or as a debt
 */
export type RespawnLogParams = {
	lostScore: number;
	repairBill: number;
	paidMoney: number;
	debtAdded: number;
	debtErased: number;
	debt: number;
};

/**
 * This class is used to log all the changes in the game database
 */
export class LogsDatabase extends Database {
	private readonly expeditionLogger = new LogsExpeditionLogger();

	private readonly blessingLogger = new LogsBlessingLogger();

	private readonly cityLogger = new LogsCityLogger();

	constructor() {
		super(getDatabaseConfiguration(botConfig, "logs", DatabaseConstants.POOLS.LOGS), `${__dirname}/models`, `${__dirname}/migrations`);
	}

	/**
	 * Override of {@link Database.init} to install a defensive Sequelize-hook
	 * boundary that prevents the logs sequelize instance from picking up a
	 * transaction belonging to **another** sequelize instance via the shared
	 * CLS namespace.
	 *
	 * ### Why this exists
	 *
	 * `Sequelize.useCLS(ns)` is a **static** method on the `Sequelize`
	 * constructor (see {@link useCLSOnSequelize} and the v6 docs). pnpm
	 * resolves a single physical copy of `sequelize`, so both
	 * {@link GameDatabase} and `LogsDatabase` share the **same** CLS
	 * namespace — there is no per-instance opt-out.
	 *
	 * As a consequence, when game-side code opens a transaction inside
	 * `withLockedEntities`, that transaction is stored in CLS under the
	 * `"transaction"` key. Any subsequent **fire-and-forget**
	 * `crowniclesInstance.logsDatabase.logXxx(...).then()` call performed in
	 * the same async context inherits that transaction and routes its
	 * INSERT through the **game** connection pool — hitting
	 * `draftbot_X_game` instead of `draftbot_X_logs` and raising
	 * `ER_NO_SUCH_TABLE` (1146). The resulting unhandled rejection corrupts
	 * the game-side commit/rollback sequencing and leaves row locks
	 * orphaned, eventually surfacing as `ER_LOCK_WAIT_TIMEOUT` (1205) on a
	 * later `/rapport`.
	 *
	 * The hook strips any inherited `options.transaction` that does not
	 * belong to the logs Sequelize instance, restoring the expected
	 * "each DB owns its own transactions" invariant. Logs writes always
	 * run with `transaction: undefined` from the perspective of game-side
	 * TXs, which is the correct behaviour — they target a different
	 * physical database.
	 *
	 * Remove this override only after Sequelize gains per-instance CLS
	 * support (or after migrating off the static `useCLS` API entirely).
	 *
	 * @param doMigrations Forwarded to {@link Database.init}.
	 */
	public override async init(doMigrations: boolean): Promise<void> {
		await super.init(doMigrations);
		this.installForeignTransactionGuard();
	}

	/**
	 * Wraps `this.sequelize.query` so that any `options.transaction`
	 * inherited from the shared CLS namespace but belonging to **another**
	 * Sequelize instance is forced to `null` before the original `query`
	 * runs.
	 *
	 * ### Why instance-level wrapping (not hooks)
	 *
	 * Looking at the Sequelize v6 `Sequelize#query` body:
	 *
	 * ```js
	 * // 1. CLS lookup populates options.transaction
	 * if (options.transaction === undefined && this.constructor._cls) {
	 *   options.transaction = this.constructor._cls.get("transaction");
	 * }
	 * // 2. Connection is resolved from that transaction
	 * const connection = await (options.transaction
	 *   ? options.transaction.connection
	 *   : this.connectionManager.getConnection(...));
	 * // 3. ONLY THEN beforeQuery fires
	 * await this.runHooks("beforeQuery", options, query);
	 * ```
	 *
	 * Both the `beforeCreate/beforeFind/...` model hooks (fire before step
	 * 1) and the `beforeQuery` sequelize hook (fires after step 2) are
	 * unusable: the foreign connection is already locked in by the time
	 * any hook runs. The only way to neutralise the foreign transaction
	 * is to intercept **before** `Sequelize#query` is entered — which
	 * means wrapping `this.sequelize.query` itself.
	 *
	 * Setting `options.transaction = null` (not `undefined`) prevents the
	 * subsequent CLS lookup inside the original `query`: Sequelize only
	 * consults CLS when the value is strictly `undefined`. `null` is
	 * treated as "explicitly no transaction" and forces the connection
	 * manager to pick a fresh connection from this instance's pool —
	 * hitting `draftbot_X_logs` instead of `draftbot_X_game`.
	 *
	 * `findOrCreate` needs one extra guard: Sequelize may create an
	 * internal savepoint transaction whose `sequelize` is the logs instance,
	 * while its parent/connection still belongs to the game transaction. We
	 * therefore walk the whole parent chain before trusting a transaction.
	 *
	 * The wrapper is installed once per instance, after `super.init()`
	 * has created `this.sequelize`. It shadows the prototype method via
	 * an own property, so the game-side Sequelize (a different instance)
	 * keeps its unmodified `query` method.
	 */
	private installForeignTransactionGuard(): void {
		const ownSequelize = this.sequelize;
		const originalQuery = ownSequelize.query.bind(ownSequelize);
		const clsHolder = Sequelize as unknown as { _cls?: { get: (key: string) => unknown } };

		/*
		 * We replace `ownSequelize.query` with a wrapper that filters out foreign
		 * transactions before forwarding to the original implementation. The cast
		 * at the end is needed because `query` is a heavily overloaded function
		 * (multiple return-type signatures depending on `options.type`), and a
		 * plain arrow function returning `Promise<unknown>` cannot be inferred as
		 * matching every overload — TypeScript only widens the call site to the
		 * last overload of an intersection.
		 */
		const patchedQuery = ((sql: Parameters<typeof originalQuery>[0], rawOptions?: Parameters<typeof originalQuery>[1]): Promise<unknown> => {
			const opts: { transaction?: Transaction | null | undefined } & Record<string, unknown> = { ...rawOptions ?? {} };

			let transaction = opts.transaction;
			if (transaction === undefined && clsHolder._cls) {
				transaction = clsHolder._cls.get(CLS_TRANSACTION_KEY) as Transaction | undefined;
			}
			if (transaction && !transactionBelongsToSequelize(transaction, ownSequelize)) {
				/*
				 * Foreign transaction (from a different Sequelize instance, e.g. the
				 * game DB) leaked into this logs-DB query via the shared CLS
				 * namespace. Force `null` to bypass the CLS lookup inside the
				 * original `query` so a fresh connection from this instance's pool
				 * is used instead of the foreign transaction's connection.
				 */
				opts.transaction = null;
			}

			return originalQuery(sql, opts as Parameters<typeof originalQuery>[1]);
		}) as typeof ownSequelize.query;
		ownSequelize.query = patchedQuery;
	}

	/**
	 * Log when a pet is freed
	 * @param freedPet
	 * @param keycloakId
	 */
	public static async logPetFree(freedPet: PetEntity, keycloakId?: string): Promise<void> {
		const logPetEntity = await LogsDatabase.findOrCreatePetEntity(freedPet);
		const player = keycloakId ? await LogsDatabase.findOrCreatePlayer(keycloakId) : null;
		await LogsPetsFrees.create({
			playerId: player?.id ?? null,
			petId: logPetEntity.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a pet is sold
	 * @param soldPet
	 * @param sellerId
	 * @param buyerId
	 * @param price
	 */
	public static async logPetSell(soldPet: PetEntity, sellerId: string, buyerId: string, price: number): Promise<void> {
		const logPetEntity = await LogsDatabase.findOrCreatePetEntity(soldPet);
		const seller = await LogsDatabase.findOrCreatePlayer(sellerId);
		const buyer = await LogsDatabase.findOrCreatePlayer(buyerId);
		if (!seller || !buyer) {
			return;
		}
		await LogsPetsSells.create({
			petId: logPetEntity.id,
			sellerId: seller.id,
			buyerId: buyer.id,
			price,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player leaves a guild
	 * @param guild
	 * @param leftKeycloakId
	 */
	public static async logGuildLeave(guild: Guild | GuildLikeType, leftKeycloakId: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const leftPlayer = await LogsDatabase.findOrCreatePlayer(leftKeycloakId);
		if (!leftPlayer) {
			return;
		}
		await LogsGuildsLeaves.create({
			guildId: logGuild.id,
			leftPlayer: leftPlayer.id,
			date: getDateLogs()
		});
	}

	/**
	 * Find or create a player in the log database
	 * @param keycloakId
	 * @returns The player or null if keycloakId is invalid
	 */
	static findOrCreatePlayer(keycloakId: string): Promise<LogsPlayers | null> {
		return findOrCreateLogsPlayer(keycloakId);
	}

	/**
	 * Log when a guild is created
	 * @param creatorKeycloakId
	 * @param guild
	 */
	public static async logGuildCreation(creatorKeycloakId: string, guild: Guild): Promise<void> {
		const creator = await LogsDatabase.findOrCreatePlayer(creatorKeycloakId);
		if (!creator) {
			return;
		}
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsCreations.create({
			guildId: guildInstance.id,
			creatorId: creator.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player joins a guild
	 * @param guild
	 * @param joinedKeycloakId
	 * @param inviterKeycloakId
	 */
	public static async logGuildJoin(guild: Guild, joinedKeycloakId: string, inviterKeycloakId: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const joiningPlayer = await LogsDatabase.findOrCreatePlayer(joinedKeycloakId);
		const invitingPlayer = await LogsDatabase.findOrCreatePlayer(inviterKeycloakId);
		if (!joiningPlayer || !invitingPlayer) {
			return;
		}
		await LogsGuildsJoins.create({
			guildId: logGuild.id,
			adderId: invitingPlayer.id,
			addedId: joiningPlayer.id,
			date: getDateLogs()
		});
	}

	/**
	 * Find or create a pet entity in the log database
	 * @param petEntity
	 */
	private static async findOrCreatePetEntity(petEntity: PetEntity): Promise<LogsPetEntities> {
		return (await LogsPetEntities.findOrCreate({
			where: {
				gameId: petEntity.id,
				creationTimestamp: dateToLogs(petEntity.creationDate)
			}
		}))[0];
	}

	/**
	 * Find or create a guild in the log database
	 * @param guild
	 */
	private static async findOrCreateGuild(guild: Guild | GuildLikeType): Promise<LogsGuilds> {
		return await findOrCreateLogsGuild(guild);
	}

	/**
	 * Allow to log a number that comes from a player but only for small numbers like his class, his level or campaign level
	 * @param keycloakId
	 * @param valueFieldName
	 * @param value
	 * @param model
	 */
	private static async logPlayerAndNumber(keycloakId: string, valueFieldName: string, value: number, model: ModelStatic<Model<object, object>>): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const values: { [key: string]: string | number } = {
			playerId: player.id,
			date: getDateLogs()
		};
		values[valueFieldName] = value;
		await model.create(values);
	}

	/**
	 * Allow to log a thing that only is about a player and a date like his daily
	 * @param keycloakId
	 * @param model
	 */
	private static async logSimplePlayerDate(keycloakId: string, model: ModelStatic<Model<object, object>>): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await model.create({
			playerId: player.id,
			date: getDateLogs()
		});
	}

	/**
	 * Allow to log a mission change about a player
	 * @param keycloakId
	 * @param missionId
	 * @param variant
	 * @param objective
	 * @param model
	 */
	private static async logMissionChange(keycloakId: string, missionId: string, variant: number, objective: number, model: ModelStatic<Model<object, object>>): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const [mission] = await LogsMissions.findOrCreate({
			where: {
				name: missionId,
				variant,
				objective
			}
		});
		await model.create({
			playerId: player.id,
			missionId: mission.id,
			date: getDateLogs()
		});
	}

	/**
	 * Allow to log a number change for example the xp or the money
	 * @param keycloakId
	 * @param value
	 * @param reason
	 * @param model
	 */
	private static async logNumberChange(keycloakId: string, value: number, reason: NumberChangeReason, model: ModelStatic<Model<object, object>>): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await model.create({
			playerId: player.id,
			value,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Allow to log information about an item in the log database
	 * @param keycloakId
	 * @param item
	 * @param model
	 */
	private static async logItem(
		keycloakId: string,
		item: GenericItem,
		model: ModelStatic<Model>
	): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await model.create({
			playerId: player.id,
			itemId: item.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log a player's money change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logMoneyChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersMoney);
	}

	/**
	 * Log a player's tokens change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logTokensChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersTokens);
	}

	/**
	 * Log a player's karma change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logKarmaChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersKarma);
	}

	/**
	 * Log a player's health change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logHealthChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersHealth);
	}

	/**
	 * Log a player's energy change (except natural regeneration)
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logEnergyChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersEnergy);
	}

	/**
	 * Log a player's xp change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logExperienceChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersExperience);
	}

	/**
	 * Log a player's score change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logScoreChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersScore);
	}

	/**
	 * Log a player's rage change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logRageChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersRage);
	}

	/**
	 * Log a player's gems change
	 * @param keycloakId
	 * @param value
	 * @param reason
	 */
	public logGemsChange(keycloakId: string, value: number, reason: NumberChangeReason): Promise<void> {
		return LogsDatabase.logNumberChange(keycloakId, value, reason, LogsPlayersGems);
	}

	/**
	 * Log a player's level change
	 * @param keycloakId
	 * @param level
	 */
	public logLevelChange(keycloakId: string, level: number): Promise<void> {
		return LogsDatabase.logPlayerAndNumber(keycloakId, "level", level, LogsPlayersLevel);
	}

	/**
	 * Record the usage of a command in the log database
	 * @param keycloakId
	 * @param origin
	 * @param subOrigin
	 * @param commandName
	 */
	public async logCommandUsage(keycloakId: string, origin: string, subOrigin: string, commandName: string): Promise<void> {
		if (commandName === ReactionCollectorReactPacket.name) { // Do not log reaction packets, there is no useful information and there are too many of them
			return;
		}

		// Skip logging for invalid keycloakId (system commands or deleted players)
		if (!keycloakId) {
			return;
		}

		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			// Skip logging if player has invalid keycloakId (e.g., system commands)
			return;
		}
		const [commandOrigin] = await LogsCommandOrigins.findOrCreate({
			where: { name: origin }
		});
		const [commandSubOrigin] = await LogsCommandSubOrigins.findOrCreate({
			where: { name: subOrigin }
		});
		const [command] = await LogsCommands.findOrCreate({
			where: { commandName }
		});
		await LogsPlayersCommands.create({
			playerId: player.id,
			originId: commandOrigin.id,
			subOriginId: commandSubOrigin.id,
			commandId: command.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log the appearance of a small event
	 * @param keycloakId
	 * @param name
	 */
	public async logSmallEvent(keycloakId: string, name: string): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const [smallEvent] = await LogsSmallEvents.findOrCreate({
			where: { name }
		});
		await LogsPlayersSmallEvents.create({
			playerId: player.id,
			smallEventId: smallEvent.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log the appearance of a big event
	 * @param keycloakId
	 * @param eventId
	 * @param possibilityName
	 * @param outcome the outcome the player got, with the intro variant it leaves for the next time
	 */
	public async logBigEvent(keycloakId: string, eventId: number, possibilityName: string, outcome: LoggedBigEventOutcome): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const [possibility] = await LogsPossibilities.findOrCreate({
			where: {
				bigEventId: eventId,
				possibilityName: possibilityName === "end" ? null : possibilityName,
				issueIndex: parseInt(outcome.id, 10)
			}
		});
		await LogsPlayersPossibilities.create({
			playerId: player.id,
			bigEventId: eventId,
			possibilityId: possibility.id,
			date: getDateLogs(),
			introVariant: outcome.introVariant ?? null
		});
	}

	/**
	 * Log a /respawn of a player, with its repair bill and the debt it leaves
	 * @param keycloakId
	 * @param respawn
	 */
	public async logRespawn(keycloakId: string, respawn: RespawnLogParams): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsRespawns.create({
			playerId: player.id,
			...respawn,
			date: getDateLogs()
		});
	}

	/**
	 * Log a repayment of the debt of a player at the notary
	 * @param keycloakId
	 * @param amount
	 * @param debt The debt left once repaid
	 */
	public async logDebtRepayment(keycloakId: string, amount: number, debt: number): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsDebtRepayments.create({
			playerId: player.id,
			amount,
			debt,
			date: getDateLogs()
		});
	}

	/**
	 * Log a new alteration of a player
	 * @param keycloakId
	 * @param alterationId
	 * @param reason
	 * @param duration
	 */
	public async logAlteration(keycloakId: string, alterationId: string, reason: NumberChangeReason, duration: number): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		switch (alterationId) {
			case Effect.OCCUPIED.id:
				await LogsPlayersOccupiedAlterations.create({
					playerId: player.id,
					duration,
					reason,
					date: getDateLogs()
				});
				break;
			default:
				await LogsPlayersStandardAlterations.create({
					playerId: player.id,
					alterationId: (await LogsAlterations.findOrCreate({
						where: {
							alteration: alterationId
						}
					}))[0].id,
					reason,
					date: getDateLogs()
				});
		}
	}

	/**
	 * Log when a player has been unlocked from jail
	 * @param buyerKeycloakId
	 * @param releasedKeycloakId
	 */
	public async logUnlock(buyerKeycloakId: string, releasedKeycloakId: string): Promise<void> {
		const [buyer] = await LogsPlayers.findOrCreate({
			where: {
				keycloakId: buyerKeycloakId
			}
		});
		const [released] = await LogsPlayers.findOrCreate({
			where: {
				keycloakId: releasedKeycloakId
			}
		});
		await LogsUnlocks.create({
			buyerId: buyer.id,
			releasedId: released.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log a player's class change
	 * @param keycloakId
	 * @param classId
	 */
	public logPlayerClassChange(keycloakId: string, classId: number): Promise<void> {
		return LogsDatabase.logPlayerAndNumber(keycloakId, "classId", classId, LogsPlayersClassChanges);
	}

	/**
	 * Log when a player does not succeed a mission
	 * @param keycloakId
	 * @param missionId
	 * @param variant
	 * @param objective
	 */
	public logMissionFailed(keycloakId: string, missionId: string, variant: number, objective: number): Promise<void> {
		return LogsDatabase.logMissionChange(keycloakId, missionId, variant, objective, LogsMissionsFailed);
	}

	/**
	 * Log when a player succeeds a mission except for the daily mission
	 * @param keycloakId
	 * @param missionId
	 * @param variant
	 * @param objective
	 */
	public logMissionFinished(keycloakId: string, missionId: string, variant: number, objective: number): Promise<void> {
		return LogsDatabase.logMissionChange(keycloakId, missionId, variant, objective, LogsMissionsFinished);
	}

	/**
	 * Log when a player starts a mission
	 * @param keycloakId
	 * @param missionId
	 * @param variant
	 * @param objective
	 */
	public logMissionFound(keycloakId: string, missionId: string, variant: number, objective: number): Promise<void> {
		return LogsDatabase.logMissionChange(keycloakId, missionId, variant, objective, LogsMissionsFound);
	}

	/**
	 * Log when a player finish a daily mission
	 * @param keycloakId
	 */
	public logMissionDailyFinished(keycloakId: string): Promise<void> {
		return LogsDatabase.logSimplePlayerDate(keycloakId, LogsMissionsDailyFinished);
	}

	/**
	 * Log when a player progress in the campaign
	 * @param keycloakId
	 * @param campaignIndex
	 */
	public logMissionCampaignProgress(keycloakId: string, campaignIndex: number): Promise<void> {
		return LogsDatabase.logPlayerAndNumber(keycloakId, "number", campaignIndex, LogsMissionsCampaignProgresses);
	}

	/**
	 * Log when a daily mission is refreshed
	 * @param missionId
	 * @param variant
	 * @param objective
	 */
	public async logMissionDailyRefreshed(missionId: string, variant: number, objective: number): Promise<void> {
		const [mission] = await LogsMissions.findOrCreate({
			where: {
				name: missionId,
				variant,
				objective
			}
		});
		await LogsMissionsDaily.create({
			missionId: mission.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when new travel is started
	 * @param keycloakId
	 * @param mapLink
	 */
	public async logNewTravel(keycloakId: string, mapLink: MapLink): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const [maplinkLog, created] = await LogsMapLinks.findOrCreate({
			where: {
				start: mapLink.startMap,
				end: mapLink.endMap
			}
		});
		if (created && MapCache.pveIslandMapLinks.includes(mapLink.id)) {
			MapCache.logsPveIslandMapLinks.push(maplinkLog.id);
		}
		await LogsPlayersTravels.create({
			playerId: player.id,
			mapLinkId: maplinkLog.id,
			date: getDateLogs()
		});
	}

	/**
	 * Save the top players from the top week. To avoid having too much data, we only save the top 15 players
	 */
	public async log15BestTopWeek(): Promise<void> {
		const players = await Players.getPlayersTop(1, 15, true);
		const now = getDateLogs();
		let position = 1;
		for (const gamePlayer of players) {
			// Skip players without a valid keycloakId (can happen with corrupted data or old records)
			if (!gamePlayer.keycloakId) {
				continue;
			}
			const player = await LogsDatabase.findOrCreatePlayer(gamePlayer.keycloakId);
			if (!player) {
				continue;
			}
			await LogsPlayers15BestTopweek.create({
				playerId: player.id,
				position,
				topWeekScore: gamePlayer.weeklyScore,
				date: now
			});
			position++;
		}
	}

	/**
	 * Log when a player gains a new item
	 * @param keycloakId
	 * @param item
	 */
	public logItemGain(keycloakId: string, item: GenericItem): Promise<unknown> {
		let itemCategoryDatabase: ModelStatic<Model>;
		switch (item.categoryName) {
			case "weapons":
				itemCategoryDatabase = LogsItemGainsWeapon;
				break;
			case "armors":
				itemCategoryDatabase = LogsItemGainsArmor;
				break;
			case "objects":
				itemCategoryDatabase = LogsItemGainsObject;
				break;
			case "potions":
				itemCategoryDatabase = LogsItemGainsPotion;
				break;
			default:
				throw new Error(`Unknown item category: ${item.categoryName}`);
		}
		return LogsDatabase.logItem(keycloakId, item, itemCategoryDatabase);
	}

	/**
	 * Log when a player receives a time boost
	 * @param keycloakId
	 * @param time - Time in minutes
	 * @param reason
	 */
	public async logTimeWarp(keycloakId: string, time: number, reason: NumberChangeReason): Promise<void> {
		if (reason === NumberChangeReason.IGNORE) {
			return;
		}
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayersTimewarps.create({
			playerId: player.id,
			time,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player sells an item
	 * @param keycloakId
	 * @param item
	 */
	public logItemSell(keycloakId: string, item: GenericItem): Promise<unknown> {
		let itemCategoryDatabase: ModelStatic<Model>;
		switch (item.categoryName) {
			case "weapons":
				itemCategoryDatabase = LogsItemSellsWeapon;
				break;
			case "armors":
				itemCategoryDatabase = LogsItemSellsArmor;
				break;
			case "objects":
				itemCategoryDatabase = LogsItemSellsObject;
				break;
			case "potions":
				itemCategoryDatabase = LogsItemSellsPotion;
				break;
			default:
				throw new Error(`Unknown item category: ${item.categoryName}`);
		}
		return LogsDatabase.logItem(keycloakId, item, itemCategoryDatabase);
	}

	/**
	 * Log when a player renames its pet
	 * @param petRenamed
	 * @param keycloakId
	 */
	public async logPetNickname(petRenamed: PetEntity, keycloakId: string): Promise<void> {
		const pet = await LogsDatabase.findOrCreatePetEntity(petRenamed);
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPetsNicknames.create({
			playerId: player.id,
			petId: pet.id,
			name: petRenamed.nickname,
			date: getDateLogs()
		});
	}

	/**
	 * Log when the shop refreshes the daily potion
	 * @param potionId
	 */
	public async logDailyPotion(potionId: number): Promise<void> {
		await LogsDailyPotions.create({
			potionId,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player is kicked from a guild
	 * @param kickedKeycloakId
	 * @param guild
	 */
	public async logGuildKick(kickedKeycloakId: string, guild: Guild): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const kickedPlayer = await LogsDatabase.findOrCreatePlayer(kickedKeycloakId);
		if (!kickedPlayer) {
			return;
		}
		await LogsGuildsKicks.create({
			guildId: logGuild.id,
			kickedPlayer: kickedPlayer.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when anything is bought from the shop
	 * @param keycloakId
	 * @param shopItem
	 * @param amount - Number of items bought (defaults to 1)
	 * @param cityId - Slug of the city the shop is in (omit for city-less shops, e.g. mission/guild gem shops)
	 */
	public async logClassicalShopBuyout(keycloakId: string, shopItem: ShopItemType, amount = 1, cityId?: string): Promise<void> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return;
		}
		await LogsClassicalShopBuyouts.create({
			playerId: logPlayer.id,
			shopItem,
			amount,
			cityId: cityId ?? null,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a daily ti
	 * @param petLoveChange
	 */
	public async logDailyTimeout(petLoveChange: boolean): Promise<void> {
		await LogsDailyTimeouts.create({
			petLoveChange,
			date: getDateLogs()
		});
	}

	/**
	 * Log when the weekly top end
	 */
	public async logTopWeekEnd(): Promise<void> {
		await LogsTopWeekEnd.create({
			date: getDateLogs()
		});
	}

	/**
	 * Log when the weekly top end
	 */
	public async logSeasonEnd(): Promise<void> {
		await LogsSeasonEnd.create({
			date: getDateLogs()
		});
	}

	/**
	 * Log when anything is bought from the mission shop
	 * @param keycloakId
	 * @param shopItem
	 * @param _amount - Ignored (kept for ShopUtils logger contract compatibility; mission shop items are one-shot)
	 * @param cityId - Slug of the city the gem shop is in (omit for non-city call sites)
	 */
	public async logMissionShopBuyout(keycloakId: string, shopItem: ShopItemType, _amount?: number, cityId?: string): Promise<void> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return;
		}
		await LogsMissionShopBuyouts.create({
			playerId: logPlayer.id,
			shopItem,
			cityId: cityId ?? null,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild ask for its daily reward
	 * @param guild
	 * @param rewardResult
	 */
	public async logGuildDaily(guild: Guild, rewardResult: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const reward = Object.values(GuildDailyConstants.REWARD_TYPES)
			.indexOf(rewardResult);
		await LogsGuildsDailies.create({
			guildId: logGuild.id,
			reward,
			date: getDateLogs()
		});
	}

	/**
	 * Log a pet transfer
	 * @param guildPet
	 * @param playerPet
	 * @param keycloakId
	 */
	public async logPetTransfer(guildPet: PetEntity | null, playerPet: PetEntity | null, keycloakId: string): Promise<void> {
		const logGuildPet = guildPet ? await LogsDatabase.findOrCreatePetEntity(guildPet) : null;
		const logPlayerPet = playerPet ? await LogsDatabase.findOrCreatePetEntity(playerPet) : null;
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPetsTransfers.create({
			playerId: player.id,
			playerPetId: logPlayerPet ? logPlayerPet.id : null,
			guildPetId: logGuildPet ? logGuildPet.id : null,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild is destroyed
	 * @param guild
	 * @param members
	 * @param guildPetsEntities
	 */
	public async logGuildDestroy(guild: Guild, members: Player[], guildPetsEntities: PetEntity[], destroyedByKeycloakId: string): Promise<void> {
		const guildInfo: GuildLikeType = {
			id: guild.id,
			name: guild.name,
			creationDate: guild.creationDate,
			chiefId: guild.chiefId
		};
		const logGuild = await LogsDatabase.findOrCreateGuild(guildInfo);
		for (const member of members) {
			if (member.id !== guildInfo.chiefId) {
				await LogsDatabase.logGuildLeave(guild, member.keycloakId);
			}
		}
		for (const guildPetEntity of guildPetsEntities) {
			await LogsDatabase.logPetFree(guildPetEntity, destroyedByKeycloakId);
		}
		await LogsGuildsDestroys.create({
			guildId: logGuild.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when an elder is demoted
	 * @param guild
	 * @param removedElderKeycloakId
	 */
	public async logGuildElderRemove(guild: Guild, removedElderKeycloakId: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const logPlayer = await LogsDatabase.findOrCreatePlayer(removedElderKeycloakId);
		if (!logPlayer) {
			return;
		}
		await LogsGuildsEldersRemoves.create({
			guildId: logGuild.id,
			removedElder: logPlayer.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild's chief is changed
	 * @param guild
	 * @param newChiefKeycloakId
	 */
	public async logGuildChiefChange(guild: Guild, newChiefKeycloakId: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const logNewChief = await LogsDatabase.findOrCreatePlayer(newChiefKeycloakId);
		if (!logNewChief) {
			return;
		}
		await LogsGuildsChiefsChanges.create({
			guildId: logGuild.id,
			newChief: logNewChief.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log all the information about a fight, this is called at the end of a fight
	 * @param fight
	 */
	public async logFight(fight: FightController): Promise<number | null> {
		const fightInitiator = fight.fightInitiator;
		const nonFightInitiator = fight.getNonFightInitiatorFighter();

		// Check if non-fight initiator is a player-based fighter (PlayerFighter or AiPlayerFighter)
		if (!(nonFightInitiator instanceof PlayerBaseFighter)) {
			return null;
		}

		const fightInitiatorPlayer = await LogsDatabase.findOrCreatePlayer(fightInitiator.player.keycloakId);
		const nonFightInitiatorPlayer = await LogsDatabase.findOrCreatePlayer(nonFightInitiator.player.keycloakId);
		if (!fightInitiatorPlayer || !nonFightInitiatorPlayer) {
			return null;
		}
		const fightInitiatorId = fightInitiatorPlayer.id;
		const nonFightInitiatorId = nonFightInitiatorPlayer.id;

		/*
		 * Reload players from DB to get current glory values
		 * This fixes a race condition where concurrent fights would use stale glory values
		 * from when the fighter was created, instead of the current values
		 */
		const freshFightInitiator = await Players.getById(fightInitiator.player.id);
		const freshNonFightInitiator = await Players.getById(nonFightInitiator.player.id);
		if (!freshFightInitiator || !freshNonFightInitiator) {
			return null;
		}

		const winner = fight.getWinnerFighter() === fightInitiator ? 1 : 2;
		const fightInitiatorAffection = await LogsDatabase.getLoggedAffection(fightInitiator);
		const player2Affection = await LogsDatabase.getLoggedAffection(nonFightInitiator);

		// Get pet type IDs if pets exist
		const fightInitiatorPetTypeId = fightInitiator.pet ? fightInitiator.pet.typeId : null;
		const nonFightInitiatorPetTypeId = nonFightInitiator.pet ? nonFightInitiator.pet.typeId : null;

		const fightResult = await LogsFightsResults.create({
			fightInitiatorId,
			fightInitiatorPoints: fightInitiator.player.score,
			player2Id: nonFightInitiatorId,
			player2Points: nonFightInitiator.player.score,
			turn: fight.turn,
			winner: fight.isADraw() ? 0 : winner,
			friendly: fight.friendly,
			fightInitiatorInitialDefenseGlory: freshFightInitiator.defenseGloryPoints,
			fightInitiatorInitialAttackGlory: freshFightInitiator.attackGloryPoints,
			fightInitiatorClassId: fightInitiator.player.class,
			player2InitialDefenseGlory: freshNonFightInitiator.defenseGloryPoints,
			player2InitialAttackGlory: freshNonFightInitiator.attackGloryPoints,
			player2ClassId: nonFightInitiator.player.class,
			fightInitiatorPetTypeId,
			player2PetTypeId: nonFightInitiatorPetTypeId,
			fightInitiatorAffectionId: fightInitiatorAffection.affectionId,
			fightInitiatorStartingState: fightInitiatorAffection.startingState,
			player2AffectionId: player2Affection.affectionId,
			player2StartingState: player2Affection.startingState,
			date: getDateLogs()
		});
		for (const player of [fightInitiator, nonFightInitiator]) {
			const fightActionsUsed: { [action: string]: number } = {};
			for (const fightAction of player.fightActionsHistory) {
				if (fightActionsUsed[fightAction.id]) {
					fightActionsUsed[fightAction.id]++;
				}
				else {
					fightActionsUsed[fightAction.id] = 1;
				}
			}
			for (const [action, count] of Object.entries(fightActionsUsed)) {
				const [fightAction] = await LogsFightsActions.findOrCreate({
					where: {
						name: action,
						classId: player.player.class
					}
				});
				await LogsFightsActionsUsed.create({
					fightId: fightResult.id,
					player: player === fightInitiator ? 1 : 2,
					actionId: fightAction.id,
					count
				});
			}
		}
		return fightResult.id;
	}

	/**
	 * The affection of a fighter as logged with its fight: its id in the alterations table and the outcome of its starting state
	 * @param fighter
	 */
	private static async getLoggedAffection(fighter: Fighter): Promise<LoggedFighterAffection> {
		const affection = fighter.getAffection();
		if (!affection) {
			return {
				affectionId: null,
				startingState: null
			};
		}
		const [loggedAlteration] = await LogsAlterations.findOrCreate({
			where: { alteration: affection.affectionId }
		});
		return {
			affectionId: loggedAlteration.id,
			startingState: toLoggedStartingState(affection)
		};
	}

	/**
	 * Log all the information about a pve fight, this is called at the end of a fight
	 * @param fight
	 * @param playerLevel Level of the player when the boss level was chosen, before the rewards of the fight
	 */
	public async logPveFight(fight: FightController, playerLevel: number): Promise<void> {
		const player = fight.fightInitiator as PlayerFighter | null;
		const monster = fight.getNonFightInitiatorFighter() as MonsterFighter | null;

		if (player && monster) {
			const logPlayer = await LogsDatabase.findOrCreatePlayer(player.player.keycloakId);
			if (!logPlayer) {
				return;
			}
			const playerId = logPlayer.id;
			const monsterStats = monster.getBaseStats();
			const winner = fight.getWinnerFighter();
			const fightResult = await LogsPveFightsResults.create({
				playerId,
				classId: player.player.class,
				playerLevel,
				monsterId: monster.monster.id,
				monsterLevel: monster.level,
				monsterFightPoints: monsterStats.maxEnergy,
				monsterAttack: monsterStats.attack,
				monsterDefense: monsterStats.defense,
				monsterSpeed: monsterStats.speed,
				turn: fight.turn,
				winner: !winner
					? PVE_FIGHT_WINNER.DRAW
					: winner === player ? PVE_FIGHT_WINNER.PLAYER : PVE_FIGHT_WINNER.MONSTER,
				date: getDateLogs()
			});
			const fightActionsUsed: { [action: string]: number } = {};
			for (const fightAction of player.fightActionsHistory) {
				if (fightActionsUsed[fightAction.id]) {
					fightActionsUsed[fightAction.id]++;
				}
				else {
					fightActionsUsed[fightAction.id] = 1;
				}
			}
			for (const [action, count] of Object.entries(fightActionsUsed)) {
				const [fightAction] = await LogsFightsActions.findOrCreate({
					where: {
						name: action,
						classId: player.player.class
					}
				});
				await LogsPveFightsActionsUsed.create({
					pveFightId: fightResult.id,
					actionId: fightAction.id,
					count
				});
			}
		}
	}

	/**
	 * Log the result of a fight against a king guard
	 * @param fight
	 * @param guard
	 * @param ratingChange - Hidden ratings before the fight and their change, null when they could not be updated
	 */
	public async logKingGuardFight(fight: FightController, guard: KingGuardFighter, ratingChange: KingGuardRatingChange | null): Promise<void> {
		const player = fight.fightInitiator;
		const logPlayer = await LogsDatabase.findOrCreatePlayer(player.player.keycloakId);
		if (!logPlayer) {
			return;
		}
		await LogsKingGuardFightsResults.create({
			playerId: logPlayer.id,
			classId: player.player.class,
			guardClassId: guard.player.class,
			guardLevel: guard.level,
			playerLevel: guard.playerLevel,
			guardId: guard.guardData.id,
			...ratingChange,
			...await LogsDatabase.getLoggedAffection(player),
			turn: fight.turn,
			winner: fight.isADraw()
				? KING_GUARD_FIGHT_WINNER.DRAW
				: fight.getWinnerFighter() === player ? KING_GUARD_FIGHT_WINNER.PLAYER : KING_GUARD_FIGHT_WINNER.GUARD,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild experience changes
	 * @param guild
	 * @param reason
	 */
	public async logGuildExperienceChange(guild: Guild, reason: NumberChangeReason): Promise<void> {
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsExperiences.create({
			guildId: guildInstance.id,
			experience: guild.experience,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild points changes
	 * @param guild
	 * @param reason
	 */
	public async logGuildPointsChange(guild: Guild, reason: NumberChangeReason): Promise<void> {
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsPoints.create({
			guildId: guildInstance.id,
			points: guild.score,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild description changes
	 * @param keycloakId
	 * @param guild
	 */
	public async logGuildDescriptionChange(keycloakId: string, guild: Guild): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsDescriptionChanges.create({
			guildId: guildInstance.id,
			playerId: player.id,
			description: guild.guildDescription,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a pet has its love changed
	 * @param petEntity
	 * @param reason
	 * @param keycloakId
	 */
	public async logPetLoveChange(petEntity: PetEntity, reason: NumberChangeReason, keycloakId: string): Promise<void> {
		const logPet = await LogsDatabase.findOrCreatePetEntity(petEntity);
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPetsLovesChanges.create({
			playerId: player.id,
			petId: logPet.id,
			lovePoints: petEntity.lovePoints,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when guild food changes
	 * @param guild
	 * @param food
	 * @param total
	 * @param reason
	 */
	public async logGuildsFoodChanges(guild: Guild, food: number, total: number, reason: NumberChangeReason): Promise<void> {
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsFoodsChanges.create({
			guildId: guildInstance.id,
			food,
			total,
			reason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild gets a new pet
	 * @param guild
	 * @param petEntity
	 */
	public async logGuildNewPet(guild: Guild, petEntity: PetEntity): Promise<void> {
		const petEntityInstance = await LogsDatabase.findOrCreatePetEntity(petEntity);
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsNewPets.create({
			guildId: guildInstance.id,
			petId: petEntityInstance.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player gets a new pet
	 * @param keycloakId
	 * @param petEntity
	 */
	public async logPlayerNewPet(keycloakId: string, petEntity: PetEntity): Promise<void> {
		const petEntityInstance = await LogsDatabase.findOrCreatePetEntity(petEntity);
		const playerInstance = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!playerInstance) {
			return;
		}
		await LogsPlayersNewPets.create({
			playerId: playerInstance.id,
			petId: petEntityInstance.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a member of a guild gets promoted to elder
	 * @param guild
	 * @param addedPlayerId
	 */
	public async logGuildElderAdd(guild: Guild, addedPlayerId: string): Promise<void> {
		const logGuild = await LogsDatabase.findOrCreateGuild(guild);
		const player = await LogsDatabase.findOrCreatePlayer(addedPlayerId);
		if (!player) {
			return;
		}
		await LogsGuildsEldersAdds.create({
			guildId: logGuild.id,
			addedElder: player.id,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a guild levels up
	 * @param guild
	 */
	public async logGuildLevelUp(guild: Guild): Promise<void> {
		const guildInstance = await LogsDatabase.findOrCreateGuild(guild);
		await LogsGuildsLevels.create({
			guildId: guildInstance.id,
			level: guild.level,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player ask for his daily reward
	 * @param keycloakId
	 * @param item
	 */
	public async logPlayerDaily(keycloakId: string, item: GenericItem): Promise<void> {
		await LogsDatabase.logItem(keycloakId, item, LogsPlayersDailies);
	}

	/**
	 * Log when a player's elo changes because of an attack
	 * @param keycloakId
	 * @param gloryPoints
	 * @param reason
	 * @param fightId
	 */
	public async logPlayersAttackGloryPoints(keycloakId: string, gloryPoints: number, reason: NumberChangeReason, fightId = -1): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayersGloryPoints.create({
			playerId: player.id,
			value: gloryPoints,
			reason,
			fightId,
			date: getDateLogs(),
			isDefense: false
		});
	}

	/**
	 * Log when a player's elo changes because of a defense
	 * @param keycloakId
	 * @param gloryPoints
	 * @param reason
	 * @param fightId
	 */
	public async logPlayersDefenseGloryPoints(keycloakId: string, gloryPoints: number, reason: NumberChangeReason, fightId = -1): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayersGloryPoints.create({
			playerId: player.id,
			value: gloryPoints,
			reason,
			fightId,
			date: getDateLogs(),
			isDefense: true
		});
	}

	/**
	 * Save the top players from the season ranking. To avoid having too much data, we only save the top 15 players
	 */
	public async log15BestSeason(): Promise<void> {
		const players = await Players.getPlayersGloryTop(1, 15);
		const now = getDateLogs();
		let position = 1;
		for (const gamePlayer of players) {
			// Skip players without a valid keycloakId (can happen with corrupted data or old records)
			if (!gamePlayer.keycloakId) {
				continue;
			}
			const player = await LogsDatabase.findOrCreatePlayer(gamePlayer.keycloakId);
			if (!player) {
				continue;
			}
			await LogsPlayers15BestSeason.create({
				playerId: player.id,
				position,
				seasonGlory: gamePlayer.getGloryPoints(),
				date: now
			});
			position++;
		}
	}

	/**
	 * Save when a player ask for his league reward
	 * @param keycloakId
	 * @param leagueLastSeason
	 */
	public async logPlayerLeagueReward(keycloakId: string, leagueLastSeason: number): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayerLeagueReward.create({
			playerId: player.id,
			leagueLastSeason,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a player is teleported
	 * @param keycloakId
	 * @param originMapLinkId
	 * @param newMapLinkId
	 */
	public async logTeleportation(keycloakId: string, originMapLinkId: number, newMapLinkId: number): Promise<void> {
		const player = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayersTeleportations.create({
			playerId: player.id,
			originMapLinkId,
			newMapLinkId,
			date: getDateLogs()
		});
	}

	/**
	 * Log when a pet expedition starts
	 */
	public logExpeditionStart(
		identifier: ExpeditionLogIdentifier,
		params: ExpeditionStartParams
	): Promise<void> {
		return this.expeditionLogger.logExpeditionStart(identifier, params);
	}

	/**
	 * Log when a pet expedition is completed
	 */
	public logExpeditionComplete(input: ExpeditionCompleteLogInput): Promise<void> {
		return this.expeditionLogger.logExpeditionComplete(input);
	}

	/**
	 * Log when a pet expedition is cancelled before departure
	 */
	public logExpeditionCancel(identifier: ExpeditionLogIdentifier, loveChange: number): Promise<void> {
		return this.expeditionLogger.logExpeditionCancel(identifier, loveChange);
	}

	/**
	 * Log when a pet is recalled from an expedition
	 */
	public logExpeditionRecall(
		identifier: ExpeditionLogIdentifier,
		params: ExpeditionRecallParams
	): Promise<void> {
		return this.expeditionLogger.logExpeditionRecall(identifier, params);
	}

	/**
	 * Count the number of expedition cancellations (cancel + recall) for a player during the current week
	 */
	public countExpeditionCancellationsThisWeek(keycloakId: string): Promise<number> {
		return this.expeditionLogger.countExpeditionCancellationsThisWeek(keycloakId);
	}

	/**
	 * Log a blessing activation
	 */
	public logBlessingActivation(params: BlessingActivationParams): Promise<void> {
		return this.blessingLogger.logBlessingActivation(params);
	}

	/**
	 * Log a blessing expiration (duration over)
	 */
	public logBlessingExpiration(blessingType: number, poolThreshold: number): Promise<void> {
		return this.blessingLogger.logBlessingExpiration(blessingType, poolThreshold);
	}

	/**
	 * Log a pool expiration (4-day timeout without filling)
	 */
	public logBlessingPoolExpiration(newThreshold: number): Promise<void> {
		return this.blessingLogger.logBlessingPoolExpiration(newThreshold);
	}

	/**
	 * Log a player contribution to the blessing pool
	 */
	public logBlessingContribution(params: BlessingContributionParams): Promise<void> {
		return this.blessingLogger.logBlessingContribution(params);
	}

	/**
	 * Get the total lifetime contribution amount for a player
	 */
	public getLifetimeContributions(keycloakId: string): Promise<number> {
		return this.blessingLogger.getLifetimeContributions(keycloakId);
	}

	/**
	 * Get all contributions since a given date, grouped by player keycloakId
	 * Used to rebuild the in-memory contributionsTracker after a restart
	 */
	public getContributionsSince(since: Date): Promise<Map<string, number>> {
		return this.blessingLogger.getContributionsSince(since);
	}

	/**
	 * Log when a player eats a meal at a city inn
	 */
	public logInnMeal(params: InnMealLogParams): Promise<void> {
		return this.cityLogger.logInnMeal(params);
	}

	/**
	 * Log when a player rents a room at a city inn
	 */
	public logInnRoom(params: InnRoomLogParams): Promise<void> {
		return this.cityLogger.logInnRoom(params);
	}

	/**
	 * Log when a player upgrades an item at the city blacksmith
	 */
	public logBlacksmithUpgrade(params: BlacksmithUpgradeLogParams): Promise<void> {
		return this.cityLogger.logBlacksmithUpgrade(params);
	}

	/**
	 * Log when a player moves an enchantment from one equipment to another at the city blacksmith
	 */
	public logBlacksmithEnchantmentTransfer(params: BlacksmithEnchantmentTransferLogParams): Promise<void> {
		return this.cityLogger.logBlacksmithEnchantmentTransfer(params);
	}

	/**
	 * Log when a player scraps an equipment at the city scrap dealer
	 */
	public logScrapDealerRecycle(params: ScrapDealerRecycleLogParams): Promise<void> {
		return this.cityLogger.logScrapDealerRecycle(params);
	}

	/**
	 * Log when a player enchants an item at the city enchanter
	 */
	public logEnchanterUse(params: EnchanterUseLogParams): Promise<void> {
		return this.cityLogger.logEnchanterUse(params);
	}

	/**
	 * Log when a player removes an enchantment for free at the city enchanter
	 */
	public logEnchanterDisenchant(params: EnchanterDisenchantLogParams): Promise<void> {
		return this.cityLogger.logEnchanterDisenchant(params);
	}

	/** Log when a player buys a home in a city */
	public logHomePurchase(params: HomePurchaseLogParams): Promise<void> {
		return this.cityLogger.logHomePurchase(params);
	}

	/** Log when a player upgrades their home level */
	public logHomeUpgrade(params: HomeUpgradeLogParams): Promise<void> {
		return this.cityLogger.logHomeUpgrade(params);
	}

	/** Log when a player moves their home to another city */
	public logHomeMove(params: HomeMoveLogParams): Promise<void> {
		return this.cityLogger.logHomeMove(params);
	}

	/** Log when a player uses their home bed to heal */
	public logHomeBedUse(params: HomeBedUseLogParams): Promise<void> {
		return this.cityLogger.logHomeBedUse(params);
	}

	/** Log when a player buys an apartment in a city */
	public logApartmentPurchase(params: ApartmentPurchaseLogParams): Promise<void> {
		return this.cityLogger.logApartmentPurchase(params);
	}

	/** Log when a player claims accumulated rent from an apartment they own */
	public logApartmentRentClaim(params: ApartmentRentClaimLogParams): Promise<void> {
		return this.cityLogger.logApartmentRentClaim(params);
	}

	/** Log when a guild chief buys or relocates the guild domain at the city notary */
	public logGuildDomainPurchase(params: GuildDomainPurchaseLogParams): Promise<void> {
		return this.cityLogger.logGuildDomainPurchase(params);
	}

	/** Log when a guild chief upgrades a guild building */
	public logGuildDomainUpgrade(params: GuildDomainUpgradeLogParams): Promise<void> {
		return this.cityLogger.logGuildDomainUpgrade(params);
	}

	/** Log a deposit (or chief reimbursement) into the guild treasury */
	public logGuildTreasuryDeposit(params: GuildTreasuryDepositLogParams): Promise<void> {
		return this.cityLogger.logGuildTreasuryDeposit(params);
	}

	/** Log when a guild member buys pet food from the guild food shop */
	public logGuildFoodShopBuy(params: GuildFoodShopBuyLogParams): Promise<void> {
		return this.cityLogger.logGuildFoodShopBuy(params);
	}

	/** Log a cooking craft attempt (success or failure) */
	public logCookingUse(params: CookingUseLogParams): Promise<void> {
		return this.cityLogger.logCookingUse(params);
	}

	/** Log a garden action (plant/water/compost/harvest) */
	public logGardenAction(params: GardenActionLogParams): Promise<void> {
		return this.cityLogger.logGardenAction(params);
	}

	/** Log a passive city visit (entry, exit, opened-menus bitmask) */
	public logCityVisit(params: CityVisitLogParams): Promise<void> {
		return this.cityLogger.logCityVisit(params);
	}
}
