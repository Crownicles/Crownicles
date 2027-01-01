import {
	col, DataTypes, fn, Model, Op, QueryTypes, Sequelize
} from "sequelize";
import InventorySlot, { InventorySlots } from "./InventorySlot";
import PetEntity from "./PetEntity";
import MissionSlot from "./MissionSlot";
import { InventoryInfos } from "./InventoryInfo";
import {
	assertPlayerHasNoPendingChanges, LockedPlayerFollowUp, LockedPlayerMutation, MissionInformationsWithoutMutation, MissionsController, PLAYER_RESYNC_CALLERS
} from "../../../missions/MissionsController";
import {
	EQUIPPED_MAIN_ITEM_SLOTS, EquippedMainItem, EquippedMainItemSlot, PlayerActiveObjects
} from "./PlayerActiveObjects";
import {
	asMilliseconds,
	daysToMilliseconds,
	getNextWeekDayMidnight,
	getOneDayAgo,
	Millisecond,
	millisecondsToSeconds,
	asMinutes,
	minutesToHours,
	minutesToMilliseconds,
	todayIsSunday
} from "../../../../../../Lib/src/utils/TimeUtils";
import { TravelTime } from "../../../maps/TravelTime";
import {
	LEAGUE_REWARD_BLOCKERS, LeagueRewardAvailability
} from "../../../../../../Lib/src/types/LeagueRewardAvailability";
import { DayOfTheWeek } from "../../../../../../Lib/src/constants/TimeConstants";
import { ItemCategory } from "../../../../../../Lib/src/constants/ItemConstants";
import { Maps } from "../../../maps/Maps";
import { RandomUtils } from "../../../../../../Lib/src/utils/RandomUtils";
import { LogsReadRequests } from "../../logs/LogsReadRequests";
import { PlayerSmallEvents } from "./PlayerSmallEvent";
import { Guild } from "./Guild";
import {
	CrowniclesPacket, makePacket
} from "../../../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerDeathPacket } from "../../../../../../Lib/src/packets/events/PlayerDeathPacket";
import { PlayerDebtRepayablePacket } from "../../../../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import { PlayerLeavePveIslandPacket } from "../../../../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import { PlayerLevelUpPacket } from "../../../../../../Lib/src/packets/events/PlayerLevelUpPacket";
import { MapLinkDataController } from "../../../../data/MapLink";
import {
	bufferUntilCommit, scheduleAfterCommit
} from "../../../../../../Lib/src/locks/scheduleAfterCommit";
import {
	MapLocation, MapLocationDataController
} from "../../../../data/MapLocation";
import { crowniclesInstance } from "../../../../app";
import { logAfterCommit } from "../../logs/logAfterCommit";
import { GenericItem } from "../../../../data/GenericItem";
import {
	Class, ClassDataController
} from "../../../../data/Class";
import {
	LockKey, withLockedEntities, LockedRowNotFoundError
} from "../../../../../../Lib/src/locks/withLockedEntities";
import {
	getCrowniclesNamespace, runInChildContext
} from "../../../../../../Lib/src/locks/CLSNamespace";
import {
	League, LeagueDataController
} from "../../../../data/League";
import { TopConstants } from "../../../../../../Lib/src/constants/TopConstants";
import { NumberChangeReason } from "../../../../../../Lib/src/constants/LogsConstants";
import { InventoryConstants } from "../../../../../../Lib/src/constants/InventoryConstants";
import { Potion } from "../../../../data/Potion";
import { Constants } from "../../../../../../Lib/src/constants/Constants";
import { FightConstants } from "../../../../../../Lib/src/constants/FightConstants";
import { PVEConstants } from "../../../../../../Lib/src/constants/PVEConstants";
import { PlayersConstants } from "../../../../../../Lib/src/constants/PlayersConstants";
import { HomeConstants } from "../../../../../../Lib/src/constants/HomeConstants";
import { EntityConstants } from "../../../../../../Lib/src/constants/EntityConstants";
import { ClassInfoConstants } from "../../../../../../Lib/src/constants/ClassInfoConstants";
import { GuildConstants } from "../../../../../../Lib/src/constants/GuildConstants";
import { MapConstants } from "../../../../../../Lib/src/constants/MapConstants";
import { Effect } from "../../../../../../Lib/src/types/Effect";
import { dispatchOrRescheduleArrivalNotification } from "../../../bot/ReportNotifications";
import {
	StatValues, ZERO_STATS
} from "../../../../../../Lib/src/types/StatValues";
import { CrowniclesLogger } from "../../../../../../Lib/src/logs/CrowniclesLogger";
import { TokensConstants } from "../../../../../../Lib/src/constants/TokensConstants";
import { MathUtils } from "../../../utils/MathUtils";

// skipcq: JS-C1003 - moment does not expose itself as an ES Module.
import moment from "moment";
import { ClassConstants } from "../../../../../../Lib/src/constants/ClassConstants";
import { CityDataController } from "../../../../data/City";
import { ItemEnchantmentKind } from "../../../../../../Lib/src/types/ItemEnchantment";
import { EnchantmentConstants } from "../../../../../../Lib/src/constants/EnchantmentConstants";
import { EnchantmentUtils } from "../../../utils/EnchantmentUtils";
import {
	EditValueParameters, HealthChange, HealthEditValueParameters, MissionHealthParameter
} from "../EditValueParameters";
import {
	snapshotAffection, tellFallenAffection
} from "../../../alterations/AffectionSheet";
import { runUnderAlterationsLock } from "../../../alterations/PlayerAlterations";
import {
	AffectionOfHealthChange, applyAffectionToHealthChange
} from "../../../alterations/AffectionHealth";
import {
	AffectionEffects, AffectionSoftening
} from "../../../../../../Lib/src/types/AlterationTypes";
import { ACTIVITY_EXITS } from "../../../../../../Lib/src/constants/AlterationConstants";
import { PlayerHealthAffectedPacket } from "../../../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { BlessingManager } from "../../../blessings/BlessingManager";
import { Homes } from "./Home";
import { getSlotCountForCategory } from "../../../../../../Lib/src/types/HomeFeatures";
import { RecipeDiscoveryService } from "../../../cooking/RecipeDiscoveryService";
import { RecipeDisplayInfo } from "../../../../../../Lib/src/types/CookingTypes";
import { RecipeDiscoverySource } from "../../../../../../Lib/src/constants/CookingConstants";
import { buildRecipesQuestPackets } from "../../../quests/CookingRecipesQuest";
import { buildNewItemSlotData } from "../../../utils/ItemSlotUtils";
import type { AiPersonality } from "../../../../../../Lib/src/constants/AiPersonalityConstants";
import { applyKingChallengeProgressUnderLock } from "../../../kingChallenge/KingChallenge";
import { getInitialPlayerGuardGlory } from "../../../fights/kingGuards/KingGuardRating";
import { getModelSequelize } from "../../../../../../Lib/src/database/ModelUtils";
import { RespawnConstants } from "../../../../../../Lib/src/constants/RespawnConstants";
import {
	capHealthLoss, getFullRecoveryTime
} from "../../../../../../Lib/src/utils/RespawnUtils";
import { clampKarma } from "../../../../../../Lib/src/utils/KarmaUtils";
import { MoneyFrozenByDebtError } from "../../../death/MoneyFrozenByDebtError";
import PlayerCookingRecipe from "./PlayerCookingRecipe";

export type PlayerEditValueParameters = {
	player: Player;
	amount: number;
	response: CrowniclesPacket[];
	reason: NumberChangeReason;
};

/**
 * Options of {@link Player.getCumulativeStats}
 */
export type CumulativeStatsOptions = {
	includePotion?: boolean;

	// The level at which the stats are computed, the player level by default
	level?: number;

	// A weapon or an armor left out of the stats, while its enchantment still applies to the remaining stats
	withoutMainItem?: EquippedMainItemSlot;
};

type ressourcesLostOnPveFaint = {
	moneyLost: number;
	guildPointsLost: number;
};

/**
 * Reasons whose token gains are allowed to push the player above the normal
 * token cap, as long as the player was below it. These are rare, reward-like sources
 * (pet expeditions, the one-time new player boost handed out during the tutorial
 * big events, the king's challenge tiers and the letters of the king during a newcomer's first week).
 */
const OVER_CAP_TOKEN_REASONS: ReadonlySet<NumberChangeReason> = new Set([
	NumberChangeReason.EXPEDITION,
	NumberChangeReason.BIG_EVENT,
	NumberChangeReason.KING_CHALLENGE,
	NumberChangeReason.ROYAL_MAIL
]);

const PLAYERS_LEVELING_UP_CONTEXT_KEY = "playersLevelingUp" as const;

// Separates the fusions the affection of the player inherited from, in their column
const AFFECTION_INHERITANCE_SEPARATOR = ",";

/**
 * The effects of an affection an equipped weapon may soften
 */
type SoftenedAffectionEffect = keyof Pick<AffectionSoftening, "healingMultiplier" | "spreadHealthLossMultiplier">;

/**
 * Tokens owned by each player, keyed by player id, when the action currently running for them started.
 * See {@link Player.runWithTokenCapReference}.
 */
const TOKEN_CAP_REFERENCES_CONTEXT_KEY = "tokenCapReferences" as const;

function getTokenCapReferences(): ReadonlyMap<number, number> | undefined {
	return getCrowniclesNamespace().get(TOKEN_CAP_REFERENCES_CONTEXT_KEY) as ReadonlyMap<number, number> | undefined;
}

/**
 * Tokens owned by the player when the action currently running for them started, if any
 */
function getTokensBeforeAction(playerId: number): number | undefined {
	return getTokenCapReferences()?.get(playerId);
}

/**
 * Compute the new token count after applying `amount` to `currentTokens`, honoring
 * the MAX cap, the over-cap reward rule, and the lower bound at 0. Used both
 * by `addTokens` to decide whether to trigger the update and by the locked
 * mutation callback to recompute against the freshly locked DB value (so a
 * concurrent token write between the caller's read and the lock acquisition is
 * never silently clobbered).
 * @param currentTokens
 * @param amount
 * @param reason
 * @param tokensBeforeAction Tokens owned when the action granting this gain started: an over-cap reward is still paid
 * when an earlier reward of the same action already brought the player to the cap
 */
function computeNewTokens(currentTokens: number, amount: number, reason: NumberChangeReason, tokensBeforeAction = currentTokens): number {
	if (amount <= 0) {
		// When spending or doing a no-op, don't clamp to MAX (preserve over-cap tokens from expeditions)
		return Math.max(0, currentTokens + amount);
	}
	if (OVER_CAP_TOKEN_REASONS.has(reason)) {
		// Reward sources can exceed the max cap, but only when the player was below MAX
		return Math.min(currentTokens, tokensBeforeAction) < TokensConstants.MAX ? currentTokens + amount : currentTokens;
	}
	if (currentTokens >= TokensConstants.MAX) {
		// Block all gains when already at or above max
		return currentTokens;
	}
	return MathUtils.clamp(currentTokens + amount, 0, TokensConstants.MAX);
}

export class Player extends Model {
	/**
	 * Build a {@link LockKey} for this player so it can participate in a
	 * `withLockedEntities([...])` composite critical section.
	 *
	 * @param id Primary key of the player to lock.
	 */
	static lockKey(id: number): LockKey<Player> {
		return {
			model: Player, id
		};
	}

	/**
	 * Convenience helper for the common case of locking a single player.
	 * Opens a Sequelize transaction, acquires `SELECT … FOR UPDATE` on the
	 * row, re-fetches it, and passes the fresh instance to `fn`. Any
	 * `player.save()` inside `fn` (directly or transitively) inherits the
	 * transaction through the shared CLS namespace.
	 */
	static withLocked<R>(id: number, fn: (player: Player) => Promise<R>): Promise<R> {
		return withLockedEntities([Player.lockKey(id)], ([player]) => fn(player));
	}

	declare readonly id: number;

	declare keycloakId: string;

	declare private health: number;

	declare fightPointsLost: number;

	declare score: number;

	declare weeklyScore: number;

	/** Number of king's challenge tiers already rewarded this week */
	declare kingChallengeTier: number;

	/** Personality of the AI defending the player in PvP fights, null for a random one at each fight */
	declare defensePersonality: AiPersonality | null;

	declare level: number;

	declare experience: number;

	declare money: number;

	declare tokens: number;

	declare class: number;

	declare guildId: number | null;

	declare nextEvent: number | null;

	/**
	 * Big event outcome whose time gain the player gets on the trip it started (`<eventId>.<possibility>.<outcome>`):
	 * the outcomeTimeGain small event tells it and applies it at the first report of that trip
	 */
	declare pendingTimeGain: string | null;

	declare petId: number | null;

	declare lastPetFree: Date;

	declare effectId: string;

	declare effectEndDate: Date;

	declare activityEndPending: boolean;

	declare affectionEndPending: boolean;

	declare effectDuration: number;

	/** Affection of the player (`Effect.NO_EFFECT.id` when none): unlike the activity, it does not pause the travel */
	declare affectionId: string;

	declare affectionStartDate: Date | null;

	/** Normal end of the affection, before its minimum duration rule */
	declare affectionEndDate: Date | null;

	/** The affection lasts at least until its trigger: the end of the next event, or the next choice of a destination */
	declare affectionLastsUntilTrigger: boolean;

	/** Health already lost to the spread health loss of the affection */
	declare affectionHealthLost: number;

	/** When the hungry character last ate the ration meant for their pet: only the first ration of a hunger is eaten */
	declare rationEatenAt: Date | null;

	/** The fusions whose effects the affection kept when it replaced them, the most recent first, separated by commas */
	declare affectionInheritedFrom: string | null;

	declare mapLinkId: number;

	declare startTravelDate: Date;

	declare insideCity: boolean;

	declare cityArrivalDate: Date | null;

	declare lastActivityAt: Date;

	declare defenseGloryPoints: number;

	declare attackGloryPoints: number;

	declare gloryPointsLastSeason: number;

	// Hidden rating against the king guards, only used to choose them: null until the first fight against one
	declare guardGloryPoints: number | null;

	declare fightCountdown: number;

	declare rage: number;

	declare banned: boolean;

	declare lastMealAt: Date;

	declare cookingLevel: number;

	declare cookingExperience: number;

	declare lastBedUsedAt: Date | null;

	declare lastGardenWatered: Date | null;

	/** When the player last joined a guild; starts the probation during which shelter pets stay out of reach. */
	declare guildJoinedAt: Date | null;

	declare furnacePosition: number;

	declare pinnedCookingRecipeId: string | null;

	declare timePotionsCookedThisWeek: number;

	declare karma: number;

	// Money owed at the notary since a death: the money of the player is frozen while it is not repaid
	declare debt: number;

	// Alteration of the lethal outcome and the time it would have taken, given back at /respawn
	declare deathEffectId: string | null;

	declare deathEffectLostTime: number;

	// Repair bills of the equipment worn during the last big events, the oldest first, separated by commas
	declare recentRepairBills: string;

	// False from a death until the player is told they rested long enough to come back with their whole health
	declare convalescenceNotified: boolean;

	declare updatedAt: Date;

	declare createdAt: Date;

	/**
	 * Get the destination id of a player
	 */
	getDestinationId(): number | null {
		const link = MapLinkDataController.instance.getById(this.mapLinkId);
		return link ? link.endMap : null;
	}

	/**
	 * Get the id of the city the player is currently in (the destination of the
	 * player's current map link is a city map), or `null` if not in a city.
	 */
	getCurrentCityId(): string | null {
		const destinationId = this.getDestinationId();
		return destinationId === null ? null : CityDataController.instance.getCityByMapId(destinationId)?.id ?? null;
	}

	/**
	 * Get the mapLocation object of the destination of the player
	 */
	public getDestination(): MapLocation | null {
		const link = MapLinkDataController.instance.getById(this.mapLinkId);
		return link ? MapLocationDataController.instance.getById(link.endMap) ?? null : null;
	}

	/**
	 * Get the origin mapLocation object of the player
	 */
	public getPreviousMap(): MapLocation | null {
		const link = MapLinkDataController.instance.getById(this.mapLinkId);
		return link ? MapLocationDataController.instance.getById(link.startMap) ?? null : null;
	}

	/**
	 * Get the origin id of the player
	 */
	public getPreviousMapId(): number | null {
		const link = MapLinkDataController.instance.getById(this.mapLinkId);
		return link ? link.startMap : null;
	}

	/**
	 * Get the current trip duration of a player
	 */
	public getCurrentTripDuration(): number | null {
		const link = MapLinkDataController.instance.getById(this.mapLinkId);
		return link ? minutesToHours(asMinutes(link.tripDuration)) : null;
	}

	/**
	 * Get the amount of experience needed to level up
	 */
	public getExperienceNeededToLevelUp(): number {
		return Math.round(
			Constants.XP.BASE_VALUE
			* Math.pow(Constants.XP.COEFFICIENT, this.level + 1)
		) - Constants.XP.MINUS;
	}

	/**
	 * Apply a gameplay mutation and its mission progress against the same freshly
	 * locked player, then synchronize this caller instance with the committed state.
	 */
	private async mutateWithMission(
		response: CrowniclesPacket[],
		mission: MissionInformationsWithoutMutation,
		mutate: LockedPlayerMutation
	): Promise<void> {
		await MissionsController.update(this, response, {
			...mission,
			applyOnLockedPlayer: mutate
		});
	}

	private async mutateWithMissions(
		response: CrowniclesPacket[],
		missions: MissionInformationsWithoutMutation[],
		mutate: LockedPlayerMutation,
		followUpUnderLock?: LockedPlayerFollowUp
	): Promise<void> {
		const [firstMission, ...otherMissions] = missions;
		await MissionsController.updateMultiple(this, response, [
			{
				...firstMission,
				applyOnLockedPlayer: mutate
			},
			...otherMissions
		], followUpUnderLock);
	}

	private async mutateLocked(mutate: LockedPlayerMutation): Promise<void> {
		assertPlayerHasNoPendingChanges(this, PLAYER_RESYNC_CALLERS.MUTATE_LOCKED);
		const updatedPlayer = await Player.withLocked(this.id, async lockedPlayer => {
			mutate(lockedPlayer);
			await lockedPlayer.save();
			return lockedPlayer;
		});
		Object.assign(this, updatedPlayer);
	}

	/**
	 * Add or remove points from the score of a player
	 * @param parameters
	 */
	public async addScore(parameters: EditValueParameters): Promise<Player> {
		if (parameters.amount > 0 && !parameters.ignoreBlessing) {
			parameters.amount = Math.round(parameters.amount * BlessingManager.getInstance().getScoreMultiplier());
		}
		const delta = parameters.amount;
		const scoreMissions: MissionInformationsWithoutMutation[] = [
			...delta > 0
				? [
					{
						missionId: "earnPoints",
						count: delta
					}
				]
				: [],
			{
				missionId: "reachScore",
				count: locked => locked.score,
				set: true
			}
		];
		await this.mutateWithMissions(
			parameters.response,
			scoreMissions,
			locked => {
				locked.score = Math.max(0, locked.score + delta);
				locked.addWeeklyScore(delta);
			},

			// Paid in the critical section of the gain: committed apart, a weekly reset between them would reset the score before its tiers are paid
			applyKingChallengeProgressUnderLock
		);
		crowniclesInstance?.logsDatabase.logScoreChange(this.keycloakId, this.score, parameters.reason)
			.then();
		return this;
	}

	/**
	 * Add or remove money and return the actual change in parameters.amount.
	 * @param parameters
	 */
	public async addMoney(parameters: EditValueParameters): Promise<Player> {
		if (!parameters.ignoreBlessing) {
			parameters.amount = BlessingManager.getInstance().applyMoneyBlessing(parameters.amount);
		}
		const delta = parameters.amount;
		if (delta > 0) {
			let debtNowRepayable = false;
			await this.mutateWithMission(parameters.response, {
				missionId: "earnMoney",
				count: delta
			}, locked => {
				const previousMoney = locked.money;
				locked.money = Math.max(0, locked.money + delta);
				debtNowRepayable = previousMoney < locked.debt && locked.money >= locked.debt;
			});
			if (debtNowRepayable) {
				await bufferUntilCommit(parameters.response, packets => {
					packets.push(makePacket(PlayerDebtRepayablePacket, { keycloakId: this.keycloakId }));
					return Promise.resolve();
				});
			}
		}
		else {
			await this.mutateLocked(locked => {
				const previousMoney = locked.money;
				locked.money = Math.max(0, previousMoney + delta);
				parameters.amount = locked.money - previousMoney;
			});
		}
		this.logBalanceAfterCommit(parameters.reason);
		return this;
	}

	private logBalanceAfterCommit(reason: NumberChangeReason): void {
		const {
			keycloakId, money
		} = this;
		logAfterCommit(logs => logs.logMoneyChange(keycloakId, money, reason));
	}

	/**
	 * Only use for spending, not losses. Both the mission and parameters.amount reflect the actual debit.
	 * The money of a player in debt is frozen: the spending throws a {@link MoneyFrozenByDebtError}, as a safety net behind
	 * the check of each screen
	 * @param parameters
	 */
	public async spendMoney(parameters: EditValueParameters): Promise<Player> {
		const amount = Math.abs(parameters.amount);
		let spent = 0;
		await this.mutateWithMission(parameters.response, {
			missionId: "spendMoney",
			count: () => spent
		}, locked => {
			if (amount > 0 && locked.isMoneyFrozen()) {
				throw new MoneyFrozenByDebtError(locked.id, locked.debt);
			}
			spent = Math.min(locked.money, amount);
			locked.money -= spent;
		});
		parameters.amount = spent;
		this.logBalanceAfterCommit(parameters.reason);
		return this;
	}

	/**
	 * Whether the money of the player is frozen: they owe a debt at the notary, the money they earn waits for its repayment
	 */
	public isMoneyFrozen(): boolean {
		return this.debt > 0;
	}

	/**
	 * Apply a token gain under lock and report how many tokens were actually
	 * granted, which can be less than requested because of the token cap.
	 */
	private async earnTokens(parameters: EditValueParameters): Promise<number> {
		let actualChange = 0;
		await this.mutateWithMissions(parameters.response, [
			{
				missionId: "earnTokens",
				count: (): number => actualChange
			},
			{
				missionId: "maxTokensReached",
				count: (locked): number => locked.tokens >= TokensConstants.MAX ? 1 : 0,
				set: true
			}
		], locked => {
			const previousTokens = locked.tokens;
			locked.tokens = computeNewTokens(previousTokens, parameters.amount, parameters.reason, getTokensBeforeAction(locked.id));
			actualChange = locked.tokens - previousTokens;
		});
		return actualChange;
	}

	/**
	 * Tokens a gain of `amount` would actually grant to this player now, given the token cap.
	 * Only meaningful on a locked instance, before granting the gain.
	 * @param amount
	 * @param reason
	 */
	public getTokenGain(amount: number, reason: NumberChangeReason): number {
		return computeNewTokens(this.tokens, amount, reason, getTokensBeforeAction(this.id)) - this.tokens;
	}

	/**
	 * Run an action whose rewards are judged against the tokens this player owns when it starts: every reward source
	 * allowed to exceed the cap (e.g. an expedition and the king's challenge tier its score crosses) is paid as long as
	 * the player was below the cap before the action, even when another reward of the action already reached it.
	 * Must be called on a locked instance. A nested call keeps the reference of the outermost action.
	 * @param body
	 */
	public async runWithTokenCapReference<T>(body: () => Promise<T>): Promise<T> {
		const references = getTokenCapReferences();
		if (references?.has(this.id)) {
			return await body();
		}
		return await runInChildContext({
			[TOKEN_CAP_REFERENCES_CONTEXT_KEY]: new Map([...references ?? [], [this.id, this.tokens]])
		}, body);
	}

	/**
	 * Add tokens to the player and return the actual gain applied.
	 *
	 * The returned value must be used when the value shown to the player depends
	 * on the capped token mutation. It is calculated on the locked instance,
	 * rather than from this caller's synchronized Sequelize instance.
	 * This is only valid for positive amounts.
	 * @param parameters
	 */
	public async addTokensAndGetActualGain(parameters: EditValueParameters): Promise<number> {
		if (parameters.amount <= 0) {
			throw new Error("addTokensAndGetActualGain requires a positive amount");
		}
		const gainedTokens = await this.earnTokens(parameters);
		if (gainedTokens === 0) {
			return 0;
		}
		await crowniclesInstance?.logsDatabase.logTokensChange(this.keycloakId, this.tokens, parameters.reason);
		return gainedTokens;
	}

	/**
	 * Add or remove tokens to the player
	 * @param parameters
	 */
	public async addTokens(parameters: EditValueParameters): Promise<Player> {
		if (parameters.amount > 0) {
			await this.addTokensAndGetActualGain(parameters);
		}
		else {
			await this.mutateLocked(locked => {
				locked.tokens = computeNewTokens(locked.tokens, parameters.amount, parameters.reason);
			});
			await crowniclesInstance?.logsDatabase.logTokensChange(this.keycloakId, this.tokens, parameters.reason);
		}
		return this;
	}

	/**
	 * Use tokens (for missions tracking) - only for spending tokens
	 * @param parameters
	 */
	public async useTokens(parameters: EditValueParameters): Promise<Player> {
		const tokensToUse = Math.abs(parameters.amount);

		await this.mutateWithMission(parameters.response, {
			missionId: "spendTokens",
			count: tokensToUse
		}, locked => {
			locked.tokens = computeNewTokens(locked.tokens, -tokensToUse, parameters.reason);
		});
		await crowniclesInstance?.logsDatabase.logTokensChange(this.keycloakId, this.tokens, parameters.reason);
		return this;
	}

	/**
	 * Return the value of glory that is displayed to the users
	 */
	public getGloryPoints(): number {
		return this.attackGloryPoints + this.defenseGloryPoints;
	}

	/**
	 * Return the hidden rating of the player against the king guards, the one of its level if it never fought one
	 */
	public getGuardGloryPoints(): number {
		return this.guardGloryPoints ?? getInitialPlayerGuardGlory(this.level);
	}

	/**
	 * Check if a player needs to level up
	 */
	public needLevelUp(): boolean {
		return this.experience >= this.getExperienceNeededToLevelUp();
	}

	/**
	 * Get the class group of a player
	 */
	public getClassGroup(): number {
		const ranges = [
			[ClassConstants.REQUIRED_LEVEL, ClassConstants.GROUP1LEVEL],
			[ClassConstants.GROUP1LEVEL, ClassConstants.GROUP2LEVEL],
			[ClassConstants.GROUP2LEVEL, ClassConstants.GROUP3LEVEL],
			[ClassConstants.GROUP3LEVEL, ClassConstants.GROUP4LEVEL]
		];
		const index = ranges.findIndex(([min, max]) => this.level >= min && this.level < max);
		return index >= 0 ? index : ranges.length;
	}

	/**
	 * Check if a player has to receive a reward for a level up
	 * @param response
	 * @param newLevel
	 */
	public async addLevelUpPacket(response: CrowniclesPacket[], newLevel: number, discoveredRecipes: RecipeDisplayInfo[]): Promise<void> {
		const healthRestored = newLevel % 10 === 0 && !this.isDead();

		const packet = makePacket(PlayerLevelUpPacket, {
			keycloakId: this.keycloakId,
			level: newLevel,
			fightUnlocked: newLevel === FightConstants.REQUIRED_LEVEL,
			guildUnlocked: newLevel === GuildConstants.REQUIRED_LEVEL,
			healthRestored,
			classesTier1Unlocked: newLevel === ClassConstants.REQUIRED_LEVEL,
			classesTier2Unlocked: newLevel === ClassConstants.GROUP1LEVEL,
			classesTier3Unlocked: newLevel === ClassConstants.GROUP2LEVEL,
			classesTier4Unlocked: newLevel === ClassConstants.GROUP3LEVEL,
			classesTier5Unlocked: newLevel === ClassConstants.GROUP4LEVEL,
			missionSlotUnlocked: Player.isMissionSlotUnlockedAtLevel(newLevel),
			pveUnlocked: newLevel === PVEConstants.MIN_LEVEL,
			statsIncreased: true,
			...discoveredRecipes.length > 0 ? { discoveredRecipes } : {}
		});

		if (healthRestored) {
			await this.addHealth({
				amount: this.getMaxHealth() - this.getHealth(),
				response,
				reason: NumberChangeReason.LEVEL_UP,
				missionHealthParameter: {
					shouldPokeMission: true,
					overHealCountsForMission: false
				}
			});
		}

		response.push(packet);
	}

	/**
	 * Level up a player if he has enough experience
	 * @param response
	 */
	public async levelUpIfNeeded(response: CrowniclesPacket[]): Promise<void> {
		const playersLevelingUp = getCrowniclesNamespace().get(PLAYERS_LEVELING_UP_CONTEXT_KEY) as ReadonlySet<number> | undefined;
		if (playersLevelingUp?.has(this.id)) {
			return;
		}
		await runInChildContext({
			[PLAYERS_LEVELING_UP_CONTEXT_KEY]: new Set([...playersLevelingUp ?? [], this.id])
		}, () => this.processLevelUps(response));
	}

	private async processLevelUps(response: CrowniclesPacket[]): Promise<void> {
		if (!this.needLevelUp()) {
			return;
		}

		let didLevelUp = false;
		await this.mutateWithMission(response, {
			missionId: "reachLevel",
			count: locked => locked.level,
			set: true
		}, locked => {
			/*
			 * Re-evaluate against the freshly-locked row in case a concurrent
			 * transaction already advanced the level: only apply the level-up
			 * if `locked` still has enough XP for its current level.
			 */
			if (!locked.needLevelUp()) {
				return;
			}
			locked.experience -= locked.getExperienceNeededToLevelUp();
			locked.level += 1;
			didLevelUp = true;
		});
		if (!didLevelUp) {
			return;
		}
		crowniclesInstance?.logsDatabase.logExperienceChange(this.keycloakId, this.experience, NumberChangeReason.LEVEL_UP)
			.then();
		crowniclesInstance?.logsDatabase.logLevelChange(this.keycloakId, this.level)
			.then();

		const recipesKnownBefore = await PlayerCookingRecipe.getDiscoveredRecipeIds(this);
		const discoveredRecipes = await RecipeDiscoveryService.syncProgressionRecipes(this, RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE, this.level, response);

		await this.addLevelUpPacket(response, this.level, discoveredRecipes);
		response.push(...await buildRecipesQuestPackets(this, recipesKnownBefore, discoveredRecipes));

		await this.processLevelUps(response);
	}

	/**
	 * This function is called when a player receives an effect after a report
	 * @param timeMalus
	 * @param effect
	 * @param reason
	 * @param response
	 */
	public async setLastReportWithEffect(timeMalus: number, effect: Effect, reason: NumberChangeReason, response: CrowniclesPacket[]): Promise<void> {
		await TravelTime.applyEffect(this, effect, timeMalus, {
			reason, response
		});
		await this.save();
	}

	/**
	 * Check if we need to kill the player (mouahaha)
	 * Idempotent: the death effect is (re)applied as long as the player has no health left, but a single
	 * {@link PlayerDeathPacket} is pushed per response, even when several health changes reach 0 in the same flow
	 * (e.g. a big event outcome that damages the player and then overwrites their effect).
	 * @param response
	 * @param reason
	 * @returns true if the player is dead
	 */
	public async killIfNeeded(response: CrowniclesPacket[], reason: NumberChangeReason): Promise<boolean> {
		if (this.health > 0) {
			return false;
		}
		const deathDate = this.getDeathDate() ?? new Date();
		if (this.effectId !== Effect.DEAD.id) {
			await TravelTime.applyEffect(this, Effect.DEAD, 0, {
				date: deathDate, reason
			});
		}
		if (!response.some(packet => packet instanceof PlayerDeathPacket)) {
			response.push(makePacket(PlayerDeathPacket, { fullRecoveryAt: deathDate.valueOf() + getFullRecoveryTime() }));
		}
		return true;
	}

	/**
	 * Check if the player has played recently
	 */
	public isInactive(): boolean {
		const lastActivityAt = this.insideCity ? this.lastActivityAt : this.startTravelDate;
		return lastActivityAt.valueOf() + TopConstants.FIFTEEN_DAYS < Date.now();
	}

	public async markActive(): Promise<void> {
		const lastActivityAt = new Date(Date.now());
		await Player.update({ lastActivityAt: fn("GREATEST", col("lastActivityAt"), lastActivityAt) }, {
			silent: true,
			where: { id: this.id }
		});
		this.lastActivityAt = lastActivityAt;

		// The value above is already persisted by the bulk update: clearing the dirty flag keeps the instance eligible for mission updates
		this.changed("lastActivityAt", false);
	}

	/**
	 * Check if the player is not active enough to be joined in the boat
	 */
	public isNotActiveEnoughToBeJoinedInTheBoat(): boolean {
		return this.startTravelDate.valueOf() + PVEConstants.TIME_AFTER_INACTIVITY_ON_BOAT_IS_NOT_ACCEPTED < Date.now();
	}

	/**
	 * Check if the player is in guild
	 */
	public hasAGuild(): boolean {
		return this.guildId !== null;
	}

	/**
	 * Check if the current effect of a player is finished
	 * @param date
	 */
	public currentEffectFinished(date: Date): boolean {
		if (this.effectId === Effect.DEAD.id || this.effectId === Effect.NOT_STARTED.id) {
			return false;
		}
		if (this.effectId === Effect.NO_EFFECT.id) {
			return true;
		}
		if (!this.effectEndDate) {
			return true;
		}
		return this.effectEndDate.valueOf() < date.valueOf();
	}

	/**
	 * The activity of the player, or its state (not started, dead): `Effect.NO_EFFECT` when there is none or when its
	 * time is over
	 * @param date
	 */
	public getActivity(date = new Date()): Effect {
		const activity = Effect.getById(this.effectId) ?? Effect.NO_EFFECT;
		if (activity === Effect.NOT_STARTED || (this.effectEndDate?.valueOf() ?? 0) > date.valueOf()) {
			return activity;
		}
		return Effect.NO_EFFECT;
	}

	/**
	 * Whether a time potion can be drunk during the current activity: always without one, otherwise only when the
	 * activity can be shortened this way (never while asleep)
	 * @param date
	 */
	public canShortenActivityWithTimePotion(date = new Date()): boolean {
		const activity = this.getActivity(date);
		return activity === Effect.NO_EFFECT || activity.allowsExit(ACTIVITY_EXITS.TIME_POTION);
	}

	/**
	 * The affection of the player while it lasts: its duration, and at least until its trigger (the end of the next
	 * event or the next choice of a destination). Null otherwise
	 * @param date
	 */
	public getAffection(date = new Date()): Effect | null {
		const affection = Effect.getById(this.affectionId);
		if (!affection?.isAffection()) {
			return null;
		}
		return this.affectionLastsUntilTrigger || (this.affectionEndDate?.valueOf() ?? 0) > date.valueOf() ? affection : null;
	}

	/**
	 * The affection of the player a treatment can cure: none when it does them good
	 * @param date
	 */
	public getTreatableAffection(date = new Date()): Effect | null {
		const affection = this.getAffection(date);
		return affection?.isBeneficial ? null : affection;
	}

	/**
	 * The fusions whose effects the affection kept when it replaced them, the most recent first
	 */
	public getAffectionInheritance(): Effect[] {
		return (this.affectionInheritedFrom?.split(AFFECTION_INHERITANCE_SEPARATOR) ?? [])
			.map(id => Effect.getById(id))
			.filter((fusion): fusion is Effect => fusion !== null);
	}

	/**
	 * Remember the fusions whose effects the affection keeps
	 * @param fusions - The most recent first
	 */
	public setAffectionInheritance(fusions: readonly Effect[]): void {
		this.affectionInheritedFrom = fusions.length > 0 ? fusions.map(fusion => fusion.id).join(AFFECTION_INHERITANCE_SEPARATOR) : null;
	}

	/**
	 * What the affection of the player does while it lasts: its own effects, completed by those of the fusions it
	 * replaced. Null without an affection. Read the effects of the affection here rather than on the affection itself
	 * @param date
	 */
	public getAffectionEffects(date = new Date()): AffectionEffects | null {
		return this.getAffection(date)?.effectsWithInheritance(this.getAffectionInheritance()) ?? null;
	}

	/**
	 * The affection of the player changing their health now, with what it does once the equipped weapon softened it
	 * @param weaponEnchantmentId - The enchantment of the equipped weapon
	 */
	public getAffectionOfHealthChange(weaponEnchantmentId: string | null): AffectionOfHealthChange | null {
		const affection = this.getAffection();
		return affection
			? {
				id: affection.id,
				effects: affection.effectsSoftenedBy(affection.effectsWithInheritance(this.getAffectionInheritance()), weaponEnchantmentId)
			}
			: null;
	}

	/**
	 * The enchantment of the equipped weapon when it may soften this effect of the affection in the slot of the player:
	 * the weapon counts at the moment the effect applies. Null, without reading the inventory, otherwise
	 * @param softened - The effect the weapon may soften
	 */
	public async getSofteningWeaponEnchantmentId(softened: SoftenedAffectionEffect): Promise<string | null> {
		if (Effect.getById(this.affectionId)?.effects.softening?.[softened] === undefined) {
			return null;
		}
		return (await InventorySlots.getMainWeaponSlot(this.id))?.itemEnchantmentId ?? null;
	}

	/**
	 * Time left before the normal end of the affection, 0 when it no longer lasts
	 * @param date
	 */
	public affectionRemainingTime(date = new Date()): Millisecond {
		if (!this.getAffection(date)) {
			return asMilliseconds(0);
		}
		return asMilliseconds(Math.max((this.affectionEndDate?.valueOf() ?? 0) - date.valueOf(), 0));
	}

	/**
	 * The alteration the other players see: the activity or the state of the player, or else their affection. Null
	 * when the player has none
	 * @param date
	 */
	public getShownAlteration(date = new Date()): Effect | null {
		const activity = this.getActivity(date);
		return activity === Effect.NO_EFFECT ? this.getAffection(date) : activity;
	}

	/**
	 * Whether the affection slot holds an affection that no longer lasts and only waits for its natural end
	 * @param date
	 */
	public isAffectionDue(date = new Date()): boolean {
		return Boolean(Effect.getById(this.affectionId)?.isAffection()) && this.getAffection(date) === null;
	}

	/**
	 * Get the amount of time remaining before the effect ends
	 */
	public effectRemainingTime(): Millisecond {
		let remainingTime = 0;
		if (Effect.getById(this.effectId)) {
			if (!this.effectEndDate || this.effectEndDate.valueOf() === 0) {
				return asMilliseconds(0);
			}
			remainingTime = this.effectEndDate.valueOf() - Date.now();
		}
		if (remainingTime < 0) {
			remainingTime = 0;
		}
		return asMilliseconds(remainingTime);
	}

	/**
	 * Check if the player is under some effect (except dead or baby)
	 */
	public isUnderEffect(): boolean {
		return [
			Effect.NOT_STARTED.id,
			Effect.NO_EFFECT.id,
			Effect.DEAD.id
		].indexOf(this.effectId) === -1;
	}

	/**
	 * Check if the player is dead and needs to respawn
	 */
	public isDead(): boolean {
		return this.effectId === Effect.DEAD.id;
	}

	/**
	 * When the player died, null while they are alive: the knock out is an endless state starting at the death
	 */
	public getDeathDate(): Date | null {
		return this.isDead() ? new Date(this.effectEndDate.valueOf() - minutesToMilliseconds(asMinutes(this.effectDuration))) : null;
	}

	/**
	 * Get the travel cost of a player this week
	 */
	public async getTravelCostThisWeek(): Promise<number> {
		const wentCount = await LogsReadRequests.getCountPVEIslandThisWeek(this.keycloakId, this.guildId);
		return PVEConstants.TRAVEL_COST[wentCount >= PVEConstants.TRAVEL_COST.length ? PVEConstants.TRAVEL_COST.length - 1 : wentCount];
	}

	/**
	 * Check if the player has a holy class
	 */
	public hasHolyClass(): boolean {
		return ClassInfoConstants.HOLY_CLASSES.includes(this.class);
	}

	/**
	 * Get the number of player that are on the same map as the player
	 */
	public async getNbPlayersOnYourMap(): Promise<number> {
		const oppositeLink = MapLinkDataController.instance.getInverseLinkOf(this.mapLinkId);

		if (!oppositeLink || !Player.sequelize) {
			return 0;
		}

		const query = `SELECT COUNT(*) as count
		               FROM players
		               WHERE (mapLinkId = :link
			               OR mapLinkId = :linkInverse)
			             AND score
			               > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				count: number;
			}[]>(await getModelSequelize(Player).query(query, {
				replacements: {
					link: this.mapLinkId,
					linkInverse: oppositeLink.id
				},
				type: QueryTypes.SELECT
			})))[0].count
		);
	}

	/**
	 * Gives an item to the player
	 * @param item
	 * @param itemLevel - Optional level for the item (only applied to weapons/armors)
	 */
	public async giveItem(item: GenericItem, itemLevel = 0, itemEnchantmentId: string | null = null): Promise<boolean> {
		const invSlots = await InventorySlots.getOfPlayer(this.id);
		if (item instanceof Potion && item.isRemedy() && await InventorySlots.storeInRemedyPocket(this.id, item)) {
			return true;
		}
		const invInfo = await InventoryInfos.getOfPlayer(this.id);
		const category = item.getCategory();
		const equippedItem = invSlots.filter(slot => slot.itemCategory === category && slot.isEquipped())[0];
		const slotData = buildNewItemSlotData(item, itemLevel, itemEnchantmentId);
		if (equippedItem && equippedItem.itemId === 0) {
			await InventorySlot.update(slotData, {
				where: {
					playerId: this.id,
					itemCategory: category,
					slot: equippedItem.slot
				}
			});
			return true;
		}
		const home = await Homes.getOfPlayer(this.id);
		const homeBonus = home?.getLevel()?.features.inventoryBonus;
		const slotsLimit = invInfo.slotLimitForCategory(category) + (homeBonus ? getSlotCountForCategory(homeBonus, category) : 0);
		const items = invSlots.filter(slot => slot.itemCategory === category && slot.slot < slotsLimit);
		if (items.length >= slotsLimit) {
			return false;
		}
		for (let i = 0; i < slotsLimit; ++i) {
			if (items.filter(slot => slot.slot === i).length === 0) {
				await InventorySlot.create({
					playerId: this.id,
					itemCategory: category,
					slot: i,
					...slotData
				});
				return true;
			}
		}
		return false;
	}

	/**
	 * Drink a potion
	 */
	public async drinkPotion(itemSlot: number): Promise<void> {
		InventorySlot.findOne({
			where: {
				playerId: this.id,
				slot: itemSlot,
				itemCategory: ItemCategory.POTION
			}
		})
			.then(async item => {
				if (item) {
					await crowniclesInstance?.logsDatabase.logItemSell(this.keycloakId, item.getItem()!);
				}
			});
		if (itemSlot === 0) {
			await InventorySlot.update(
				{
					itemId: InventoryConstants.POTION_DEFAULT_ID
				},
				{
					where: {
						slot: 0,
						itemCategory: ItemCategory.POTION,
						playerId: this.id
					}
				}
			);
			return;
		}

		await InventorySlot.destroy({
			where: {
				playerId: this.id,
				slot: itemSlot,
				itemCategory: ItemCategory.POTION
			}
		});
	}

	/**
	 * Get the attack, defense and speed of the player class at the given level
	 * @param level The level at which the stats are computed, the player level by default
	 */
	public getMaxStatsValue(level = this.level): StatValues {
		const playerClass = ClassDataController.instance.getById(this.class);
		if (!playerClass) {
			return {
				attack: 0, defense: 0, speed: 0
			};
		}
		return {
			attack: playerClass.getAttackValue(level),
			defense: playerClass.getDefenseValue(level),
			speed: playerClass.getSpeedValue(level)
		};
	}

	/**
	 * Check if a player has an empty mission slot
	 */
	public hasEmptyMissionSlot(missionSlots: MissionSlot[]): boolean {
		return missionSlots.filter(slot => !slot.isCampaign()).length < this.getMissionSlotsNumber();
	}

	/**
	 * Give experience to a player
	 * @param parameters
	 */
	public async addExperience(parameters: EditValueParameters): Promise<Player> {
		const delta = parameters.amount;
		if (delta > 0) {
			await this.mutateWithMission(parameters.response, {
				missionId: "earnXP",
				count: delta
			}, locked => {
				locked.experience += delta;
			});
		}
		else {
			await this.mutateLocked(locked => {
				locked.experience += delta;
			});
		}
		crowniclesInstance?.logsDatabase.logExperienceChange(this.keycloakId, this.experience, parameters.reason)
			.then();

		await this.levelUpIfNeeded(parameters.response);
		return this;
	}

	/**
	 * Whether reaching the given level unlocks a new secondary mission slot
	 * @param level
	 */
	public static isMissionSlotUnlockedAtLevel(level: number): boolean {
		return level === Constants.MISSIONS.SLOT_2_LEVEL
			|| level === Constants.MISSIONS.SLOT_3_LEVEL;
	}

	/**
	 * Get the number of secondary missions a player can have at maximum
	 */
	public getMissionSlotsNumber(): number {
		if (this.level >= Constants.MISSIONS.SLOT_3_LEVEL) {
			return 3;
		}
		if (this.level >= Constants.MISSIONS.SLOT_2_LEVEL) {
			return 2;
		}
		return 1;
	}

	/**
	 * Set the pet of the player
	 * @param petEntity
	 */
	public setPet(petEntity: PetEntity): void {
		this.petId = petEntity.id;
		crowniclesInstance?.logsDatabase.logPlayerNewPet(this.keycloakId, petEntity)
			.then();
	}

	/**
	 * Get the attack, defense and speed a weapon or an armor adds to the player: each of them is capped by the stat of the class
	 * @param mainItem The equipped weapon or armor
	 * @param maxStats The stats of the class, see {@link getMaxStatsValue}
	 */
	public static getCappedMainItemStats(mainItem: EquippedMainItem, maxStats: StatValues): StatValues {
		return {
			attack: Math.min(mainItem.item.getAttack(mainItem.itemLevel), maxStats.attack),
			defense: Math.min(mainItem.item.getDefense(mainItem.itemLevel), maxStats.defense),
			speed: Math.min(mainItem.item.getSpeed(mainItem.itemLevel), maxStats.speed)
		};
	}

	/**
	 * Sum, for each stat, the class stat and the stats of the equipped items (capped by the class), before rounding and enchantments
	 * @param playerActiveObjects
	 * @param options
	 */
	private getRawCumulativeStats(playerActiveObjects: PlayerActiveObjects, {
		includePotion = true, level = this.level, withoutMainItem
	}: CumulativeStatsOptions): StatValues {
		const maxStats = this.getMaxStatsValue(level);
		const potion = playerActiveObjects.potion.item;
		const parts: StatValues[] = [
			maxStats,
			...EQUIPPED_MAIN_ITEM_SLOTS
				.filter(slot => slot !== withoutMainItem)
				.map(slot => Player.getCappedMainItemStats(playerActiveObjects[slot], maxStats)),
			playerActiveObjects.object.item.getCappedStats(maxStats),
			includePotion
				? {
					attack: potion.getAttack(), defense: potion.getDefense(), speed: potion.getSpeed()
				}
				: ZERO_STATS
		];
		return parts.reduce((total, part) => ({
			attack: total.attack + part.attack,
			defense: total.defense + part.defense,
			speed: total.speed + part.speed
		}), ZERO_STATS);
	}

	/**
	 * Calculate the attack, defense and speed of the player: this is the single formula of the fight stats.
	 * The speed enchantment of the armor multiplies the whole speed. Attack and defense enchantments are not applied here:
	 * they act as multipliers on the damage dealt and received in fights
	 * (see {@link EnchantmentUtils.getOutgoingDamageMultiplier} and {@link EnchantmentUtils.getIncomingDamageMultiplier})
	 * @param playerActiveObjects
	 * @param options
	 */
	public getCumulativeStats(playerActiveObjects: PlayerActiveObjects, options: CumulativeStatsOptions = {}): StatValues {
		const raw = this.getRawCumulativeStats(playerActiveObjects, options);
		const speedMultiplier = EnchantmentUtils.getEnchantmentMultiplier(playerActiveObjects, ItemEnchantmentKind.SPEED, EnchantmentConstants.SPEED_MULTIPLIER);
		return {
			attack: Math.max(0, Math.round(raw.attack)),
			defense: Math.max(0, Math.round(raw.defense)),
			speed: Math.max(0, Math.round(raw.speed * speedMultiplier))
		};
	}

	/**
	 * Get the share of the fight stats an equipped weapon or armor provides, enchantments and rounding included:
	 * it is the difference between the stats with and without the item, its enchantment still applying to the remaining stats
	 * @param playerActiveObjects
	 * @param slot
	 * @param options
	 */
	public getMainItemStatsContribution(playerActiveObjects: PlayerActiveObjects, slot: EquippedMainItemSlot, options: Omit<CumulativeStatsOptions, "withoutMainItem"> = {}): StatValues {
		const withItem = this.getCumulativeStats(playerActiveObjects, options);
		const withoutItem = this.getCumulativeStats(playerActiveObjects, {
			...options,
			withoutMainItem: slot
		});
		return {
			attack: withItem.attack - withoutItem.attack,
			defense: withItem.defense - withoutItem.defense,
			speed: withItem.speed - withoutItem.speed
		};
	}

	/**
	 * Calculate the cumulative attack of the player, see {@link getCumulativeStats}
	 * @param playerActiveObjects
	 * @param includePotion
	 * @param level The level at which the stat is computed, the player level by default
	 */
	public getCumulativeAttack(playerActiveObjects: PlayerActiveObjects, includePotion = true, level = this.level): number {
		return this.getCumulativeStats(playerActiveObjects, {
			includePotion, level
		}).attack;
	}

	/**
	 * Calculate the cumulative defense of the player, see {@link getCumulativeStats}
	 * @param playerActiveObjects
	 * @param includePotion
	 * @param level The level at which the stat is computed, the player level by default
	 */
	public getCumulativeDefense(playerActiveObjects: PlayerActiveObjects, includePotion = true, level = this.level): number {
		return this.getCumulativeStats(playerActiveObjects, {
			includePotion, level
		}).defense;
	}

	/**
	 * Calculate the cumulative speed of the player, see {@link getCumulativeStats}
	 * @param playerActiveObjects
	 * @param includePotion
	 * @param level The level at which the stat is computed, the player level by default
	 */
	public getCumulativeSpeed(playerActiveObjects: PlayerActiveObjects, includePotion = true, level = this.level): number {
		return this.getCumulativeStats(playerActiveObjects, {
			includePotion, level
		}).speed;
	}

	/**
	 * The speed the events read: none while the affection of the player makes them sluggish (Slow), so that they outrun
	 * nothing, and less while it slows them down (Soaked). A whole number, as the requirements of the outcomes expect. The
	 * fights keep the effect the affection has in them
	 * @param playerActiveObjects
	 * @param date
	 */
	public getEventSpeed(playerActiveObjects: PlayerActiveObjects, date = new Date()): number {
		const effects = this.getAffectionEffects(date);
		return effects?.sluggish ? 0 : Math.round(this.getCumulativeSpeed(playerActiveObjects) * (effects?.eventSpeedMultiplier ?? 1));
	}

	/**
	 * Get the player cumulative energy
	 */
	public getCumulativeEnergy(playerActiveObjects: PlayerActiveObjects): number {
		const maxEnergy = this.getMaxCumulativeEnergy(playerActiveObjects);
		return Math.max(0, Math.min(maxEnergy - this.fightPointsLost, maxEnergy));
	}

	public getRatioCumulativeEnergy(playerActiveObjects: PlayerActiveObjects): number {
		return this.getCumulativeEnergy(playerActiveObjects) / this.getMaxCumulativeEnergy(playerActiveObjects);
	}

	/**
	 * Return the player max health
	 */
	public getMaxHealth(): number {
		const playerClass = ClassDataController.instance.getById(this.class);
		return playerClass?.getMaxHealthValue(this.level) ?? 100;
	}

	/**
	 * Get the player max cumulative energy
	 * @param playerActiveObjects
	 * @param level The level at which the max energy is computed, the player level by default
	 */
	public getMaxCumulativeEnergy(playerActiveObjects: PlayerActiveObjects, level = this.level): number {
		const playerClass = ClassDataController.instance.getById(this.class);
		const multiplier = EnchantmentUtils.getEnchantmentMultiplier(playerActiveObjects, ItemEnchantmentKind.MAX_ENERGY, EnchantmentConstants.MAX_ENERGY_MULTIPLIER);

		return Math.round((playerClass?.getMaxCumulativeEnergyValue(level) ?? FightConstants.PLAYER_MAX_ENERGY) * multiplier);
	}

	/**
	 * Share of the max health a single loss can take from the player: more while an affection makes them fragile
	 */
	public getHealthLossCapRatio(): number {
		return this.getAffectionEffects()?.fragile ? RespawnConstants.FRAGILE_HEALTH_LOSS_CAP_RATIO : RespawnConstants.HEALTH_LOSS_CAP_RATIO;
	}

	/**
	 * Cap a health change before the affection of the player applies to it: no single loss takes more than
	 * HEALTH_LOSS_CAP_RATIO of the max health, so that a fragile affection, which multiplies the losses, brings it to
	 * FRAGILE_HEALTH_LOSS_CAP_RATIO at most ({@link getHealthLossCapRatio})
	 * @param healthDelta
	 */
	public capHealthLoss(healthDelta: number): number {
		return capHealthLoss(healthDelta, {
			maxHealth: this.getMaxHealth(),
			capRatio: RespawnConstants.HEALTH_LOSS_CAP_RATIO
		});
	}

	/**
	 * Add health to the player. A loss is capped by {@link capHealthLoss} unless it is `uncappedLoss`: the amount of the
	 * parameters is then updated to the loss actually applied, for the callers to show it
	 * Note: this method automatically calls {@link killIfNeeded} after updating the health, so no code path can
	 * leave the player alive with 0 health (#4597). A lethal change therefore persists the player through
	 * {@link TravelTime.applyEffect}: callers must hold the player lock.
	 * @param parameters - Object containing amount, response, reason and optional missionHealthParameter
	 */
	public async addHealth(parameters: HealthEditValueParameters): Promise<HealthChange> {
		const missionParam: MissionHealthParameter = parameters.missionHealthParameter ?? {
			overHealCountsForMission: true,
			shouldPokeMission: true
		};

		if (!parameters.uncappedLoss) {
			parameters.amount = this.capHealthLoss(parameters.amount);
		}
		const change = await this.applyHealthDelta(parameters, missionParam);
		if (change.share && !parameters.inlineAffectionShare) {
			parameters.response.push(makePacket(PlayerHealthAffectedPacket, {
				keycloakId: this.keycloakId,
				share: change.share
			}));
		}

		const {
			keycloakId, health
		} = this;
		logAfterCommit(logs => logs.logHealthChange(keycloakId, health, parameters.reason));
		await this.killIfNeeded(parameters.response, parameters.reason);
		return change;
	}

	/**
	 * Change the class of the player, rescaling their health and energy so they keep the same ratios.
	 *
	 * Both maximums depend on the class, so they have to be read before the class actually changes: computing the
	 * health target on the old scale while {@link addHealth} applies the delta on the new one made the difference be
	 * subtracted twice and dropped players to 0 health (#4597).
	 * @param newClassId
	 * @param playerActiveObjects
	 * @param response
	 */
	public async changeClass(newClassId: number, playerActiveObjects: PlayerActiveObjects, response: CrowniclesPacket[]): Promise<void> {
		const previousMaxHealth = this.getMaxHealth();
		const previousHealth = Math.min(this.getHealthValue(), previousMaxHealth);
		const previousEnergyLostRatio = this.fightPointsLost / this.getMaxCumulativeEnergy(playerActiveObjects);

		this.class = newClassId;

		/*
		 * Persist the selected class before the health rescale. `addHealth` may re-fetch this player under the
		 * current transaction; without this flush, that nested lock reads the former class and synchronizes it
		 * back onto this instance, silently cancelling the class change (#4817).
		 */
		await this.save();

		const targetHealth = Math.ceil(previousHealth / previousMaxHealth * this.getMaxHealth());
		await this.addHealth({
			amount: targetHealth - this.getHealth(),
			response,
			reason: NumberChangeReason.CLASS,
			uncappedLoss: true,
			missionHealthParameter: {
				shouldPokeMission: false,
				overHealCountsForMission: false
			}
		});
		this.setEnergyLost(
			Math.ceil(previousEnergyLostRatio * this.getMaxCumulativeEnergy(playerActiveObjects)),
			NumberChangeReason.CLASS,
			playerActiveObjects
		);
	}

	/**
	 * Forget the defense personality when the class of the player does not offer it, so that the stored personality
	 * is always the one defending the player
	 * @param classPersonalities Defense personalities offered by the class of the player
	 * @returns The forgotten personality, if any
	 */
	public forgetDefensePersonalityNotIn(classPersonalities: readonly AiPersonality[]): AiPersonality | undefined {
		const personality = this.defensePersonality;
		if (!personality || classPersonalities.includes(personality)) {
			return undefined;
		}
		this.defensePersonality = null;
		return personality;
	}

	/**
	 * Get the raw health value of the player (without max capping)
	 * Use getHealth() when the value should be capped to the max health
	 */
	public getHealthValue(): number {
		return this.health;
	}

	/**
	 * Get the health of the player (capped to max health)
	 */
	public getHealth(): number {
		return Math.min(this.health, this.getMaxHealth());
	}

	/**
	 * Add and logs energy gain
	 * @param energy
	 * @param reason
	 * @param playerActiveObjects
	 */
	public addEnergy(energy: number, reason: NumberChangeReason, playerActiveObjects: PlayerActiveObjects): void {
		this.setEnergyLost(Math.max(0, this.fightPointsLost - energy), reason, playerActiveObjects);
	}

	/**
	 * Set the energy lost of the player to a specific value
	 * @param energy
	 * @param reason
	 * @param playerActiveObjects
	 */
	public setEnergyLost(energy: number, reason: NumberChangeReason, playerActiveObjects: PlayerActiveObjects): void {
		this.fightPointsLost = Math.min(energy, this.getMaxCumulativeEnergy(playerActiveObjects));
		const {
			keycloakId, fightPointsLost
		} = this;
		logAfterCommit(logs => logs.logEnergyChange(keycloakId, fightPointsLost, reason));
	}

	/**
	 * Leave the PVE island if no energy left
	 * @param response
	 * @param playerActiveObjects
	 */
	public async leavePVEIslandIfNoEnergy(response: CrowniclesPacket[], playerActiveObjects: PlayerActiveObjects): Promise<boolean> {
		if (!(Maps.isOnPveIsland(this) && this.fightPointsLost >= this.getMaxCumulativeEnergy(playerActiveObjects))) {
			return false;
		}
		const {
			moneyLost,
			guildPointsLost
		} = await this.getAndApplyLostRessourcesOnPveFaint(response);
		const packet = makePacket(PlayerLeavePveIslandPacket, {
			moneyLost,
			guildPointsLost
		});
		response.push(packet);
		await Maps.stopTravel(this);
		const mapLink = MapLinkDataController.instance.getById(MapConstants.WATER_MAP_LINKS[RandomUtils.randInt(0, MapConstants.WATER_MAP_LINKS.length)]);
		if (mapLink) {
			await Maps.startTravel(
				this,
				mapLink,
				Date.now()
			);
		}

		// An affection that ran out during the fight ends first, which gives health and counts for the missions: only under the locks
		await runUnderAlterationsLock(this, async locked => {
			const previous = snapshotAffection(locked);
			await TravelTime.applyEffect(locked, Effect.CONFOUNDED, 0, {
				reason: NumberChangeReason.PVE_ISLAND, response
			});
			await tellFallenAffection(locked, Effect.CONFOUNDED, response, previous);
		});
		await PlayerSmallEvents.removeSmallEventsOfPlayer(this.id);
		return true;
	}

	/**
	 * Get the amount of breath a player has at the beginning of a fight
	 * @param playerActiveObjects When provided, the base breath enchantment bonus is taken into account
	 */
	public getBaseBreath(playerActiveObjects?: PlayerActiveObjects): number {
		const playerClass = ClassDataController.instance.getById(this.class);
		const baseBreath = playerClass?.baseBreath ?? FightConstants.DEFAULT_BASE_BREATH;
		if (!playerActiveObjects) {
			return baseBreath;
		}
		const baseBreathEnchantLevel = EnchantmentUtils.getEnchantmentLevel(playerActiveObjects.weapon.itemEnchantmentId, ItemEnchantmentKind.BASE_BREATH);
		return baseBreath + baseBreathEnchantLevel * EnchantmentConstants.BASE_BREATH_BONUS;
	}

	/**
	 * Get the max amount of breath a player can have
	 * @param playerActiveObjects When provided, the max breath enchantment bonus is taken into account
	 */
	public getMaxBreath(playerActiveObjects?: PlayerActiveObjects): number {
		const playerClass = ClassDataController.instance.getById(this.class);
		const maxBreath = playerClass?.maxBreath ?? FightConstants.DEFAULT_MAX_BREATH;
		if (!playerActiveObjects) {
			return maxBreath;
		}
		const hasMaxBreathEnchant = EnchantmentUtils.hasEnchantmentOfKind(playerActiveObjects.armor.itemEnchantmentId, ItemEnchantmentKind.MAX_BREATH);
		return hasMaxBreathEnchant ? maxBreath + EnchantmentConstants.MAX_BREATH_BONUS : maxBreath;
	}

	/**
	 * Get the amount of breath a player will get at the end of each turn
	 */
	public getBreathRegen(): number {
		const playerClass = ClassDataController.instance.getById(this.class);
		return playerClass?.breathRegen ?? FightConstants.DEFAULT_BREATH_REGEN;
	}

	/**
	 * Get the profile's color of the player
	 */
	public getProfileColor(): string | null {
		if (this.level < FightConstants.REQUIRED_LEVEL) {
			return null;
		}
		const playerLeague = this.getLeague();
		return playerLeague.color;
	}

	/**
	 * Get the league of the player
	 */
	public getLeague(): League {
		return LeagueDataController.instance.getByGlory(this.getGloryPoints());
	}

	/**
	 * Get the league of the player at the end of the last season
	 */
	public getLeagueLastSeason(): League {
		return LeagueDataController.instance.getByGlory(this.gloryPointsLastSeason);
	}

	/**
	 * Set the glory points of the player
	 * @param gloryPoints
	 * @param isDefense - true if the points to set are the defense Glory points
	 * @param reason
	 * @param response
	 * @param fightId
	 */
	public async setGloryPoints(gloryPoints: number, isDefense: boolean, reason: NumberChangeReason, response: CrowniclesPacket[], fightId: number | null = null): Promise<void> {
		if (isDefense) {
			await crowniclesInstance?.logsDatabase.logPlayersDefenseGloryPoints(this.keycloakId, gloryPoints, reason, fightId ?? undefined);
		}
		else {
			await crowniclesInstance?.logsDatabase.logPlayersAttackGloryPoints(this.keycloakId, gloryPoints, reason, fightId ?? undefined);
		}
		await this.mutateWithMission(response, {
			missionId: "reachGlory",

			/*
			 * Compute the total from the locked row AFTER applyOnLockedPlayer has
			 * written the new glory value, so a concurrent attack/defense glory
			 * update is included rather than overwritten.
			 */
			count: locked => locked.attackGloryPoints + locked.defenseGloryPoints,
			set: true
		}, locked => {
			if (isDefense) {
				locked.defenseGloryPoints = gloryPoints;
			}
			else {
				locked.attackGloryPoints = gloryPoints;
			}
		});
	}

	/**
	 * Get the amount of points to award to the player at the end of the season
	 */
	public async getLastSeasonScoreToAward(): Promise<number> {
		const rank = await Players.getLastSeasonGloryRankById(this.id);
		if (rank > FightConstants.ELO.MAX_RANK_FOR_LEAGUE_POINTS_REWARD) {
			return 0;
		}
		const pointsToAward = Math.round(
			2995 - Math.sqrt(80000 * (rank - 1)) + 5 * rank
		);
		return Math.ceil(pointsToAward / 10) * 10;
	}

	/**
	 * Check in the logs if the player has claimed the league reward for the current season returns true if we find a value in the logs for the last 24 hours
	 */
	async hasClaimedLeagueReward(): Promise<boolean> {
		const dateOfLastLeagueReward = await LogsReadRequests.getDateOfLastLeagueReward(this.keycloakId);

		// Beware, the date of the last league reward is in seconds
		return dateOfLastLeagueReward !== null && !(dateOfLastLeagueReward < millisecondsToSeconds(getOneDayAgo()));
	}

	/**
	 * Blockers known without reading the logs, so the claim command keeps checking the already
	 * claimed case under its lock.
	 */
	getLeagueRewardSchedule(ignoreDate = false): Exclude<LeagueRewardAvailability, {
		type: typeof LEAGUE_REWARD_BLOCKERS.ALREADY_CLAIMED;
	}> {
		if (!ignoreDate && !todayIsSunday()) {
			return {
				type: LEAGUE_REWARD_BLOCKERS.NOT_SUNDAY, nextSunday: getNextWeekDayMidnight(DayOfTheWeek.SATURDAY)
			};
		}
		return this.gloryPointsLastSeason === 0 ? { type: LEAGUE_REWARD_BLOCKERS.NO_POINTS } : null;
	}

	async getLeagueRewardAvailability(): Promise<LeagueRewardAvailability> {
		const schedule = this.getLeagueRewardSchedule();
		if (schedule) {
			return schedule;
		}
		return await this.hasClaimedLeagueReward() ? { type: LEAGUE_REWARD_BLOCKERS.ALREADY_CLAIMED } : null;
	}

	public async addRage(parameters: EditValueParameters): Promise<void> {
		const amount = parameters.amount > 0 && BlessingManager.getInstance().isRageAmplified()
			? parameters.amount * 2
			: parameters.amount;
		if (parameters.amount > 0) {
			await this.mutateWithMission(parameters.response, {
				missionId: "gainRage",
				count: parameters.amount
			}, locked => {
				locked.rage += amount;
			});
		}
		else {
			await this.mutateLocked(locked => {
				locked.rage += amount;
			});
		}
		crowniclesInstance?.logsDatabase.logRageChange(this.keycloakId, this.rage, parameters.reason)
			.then();
	}

	public async setRage(rage: number, reason: NumberChangeReason): Promise<void> {
		await this.mutateLocked(locked => {
			locked.rage = rage;
		});
		crowniclesInstance?.logsDatabase.logRageChange(this.keycloakId, this.rage, reason)
			.then();
	}

	/**
	 * Add karma to the player, within its bounds
	 * @param karmas
	 * @param reason
	 * @param _response
	 * @returns the change really applied, 0 when the karma is already at its bound
	 */
	public async addKarma(karmas: number, _response: CrowniclesPacket[], reason: NumberChangeReason): Promise<number> {
		let applied = 0;
		await this.mutateLocked(locked => {
			const karma = clampKarma(locked.karma + karmas);
			applied = karma - locked.karma;
			locked.karma = karma;
		});
		if (applied !== 0) {
			this.logKarmaAfterCommit(reason);
		}
		return applied;
	}

	/**
	 * Set the karma of the player to a specific value, within its bounds
	 * @param karmas
	 * @param reason
	 */
	public async setKarma(karmas: number, reason: NumberChangeReason): Promise<void> {
		await this.mutateLocked(locked => {
			locked.karma = clampKarma(karmas);
		});
		this.logKarmaAfterCommit(reason);
	}

	private logKarmaAfterCommit(reason: NumberChangeReason): void {
		const {
			keycloakId, karma
		} = this;
		logAfterCommit(logs => logs.logKarmaChange(keycloakId, karma, reason));
	}

	/**
	 * Record that the player slept in a bed outside the city menu (a big event outcome), which starts the cooldown shared by every bed
	 * @param now - When the player went to bed
	 */
	public async markBedUsed(now: Date): Promise<void> {
		await this.mutateLocked(locked => {
			locked.lastBedUsedAt = now;
		});
	}

	/**
	 * Check if the player has enough energy to join the island or fight
	 */
	hasEnoughEnergyToFight(playerActiveObjects: PlayerActiveObjects): boolean {
		return this.getCumulativeEnergy(playerActiveObjects) / this.getMaxCumulativeEnergy(playerActiveObjects) >= PVEConstants.MINIMAL_ENERGY_RATIO;
	}

	/**
	 * Calculate and apply maluses on money and guild points when a player faints on PVE island
	 * @param response
	 */
	private async getAndApplyLostRessourcesOnPveFaint(response: CrowniclesPacket[]): Promise<ressourcesLostOnPveFaint> {
		const malusMultiplier = this.hasAGuild() ? PVEConstants.MONEY_MALUS_MULTIPLIER_FOR_GUILD_PLAYERS : PVEConstants.MONEY_MALUS_MULTIPLIER_FOR_SOLO_PLAYERS;
		let moneyLost = Math.round(this.level * PVEConstants.MONEY_LOST_PER_LEVEL_ON_DEATH * malusMultiplier);
		if (moneyLost > this.money) {
			moneyLost = this.money;
		}
		await this.addMoney({
			amount: -moneyLost,
			response,
			reason: NumberChangeReason.PVE_ISLAND
		});
		await this.save();

		return {
			moneyLost,
			guildPointsLost: await this.loseGuildPointsOnPveFaint(response)
		};
	}

	/**
	 * Take the points a faint costs to the guild of the player, up to those it has. The guild is locked: its other
	 * members on the island may be winning points at the same time
	 * @param response
	 * @returns the points lost
	 */
	private async loseGuildPointsOnPveFaint(response: CrowniclesPacket[]): Promise<number> {
		if (!this.guildId) {
			return 0;
		}
		const malus = PVEConstants.GUILD_POINTS_LOST_ON_DEATH
			+ RandomUtils.crowniclesRandom.integer(-PVEConstants.RANDOM_RANGE_FOR_GUILD_POINTS_LOST_ON_DEATH, PVEConstants.RANDOM_RANGE_FOR_GUILD_POINTS_LOST_ON_DEATH);
		try {
			return await Guild.withLocked(this.guildId, async guild => {
				const pointsLost = Math.min(malus, guild.score);
				await guild.addScore({
					amount: -pointsLost,
					response,
					reason: NumberChangeReason.PVE_ISLAND
				});
				await guild.save();
				return pointsLost;
			});
		}
		catch (error) {
			if (error instanceof LockedRowNotFoundError) {
				return 0;
			}
			throw error;
		}
	}

	/**
	 * Add points to the weekly score of the player
	 * @param weeklyScore
	 */
	private addWeeklyScore(weeklyScore: number): void {
		this.weeklyScore += weeklyScore;
		this.setWeeklyScore(this.weeklyScore);
	}

	/**
	 * Set the weekly score of the player to a specific value this is only called from addWeeklyScore
	 * @param weeklyScore
	 */
	private setWeeklyScore(weeklyScore: number): void {
		if (weeklyScore > 0) {
			this.weeklyScore = weeklyScore;
		}
		else {
			this.weeklyScore = 0;
		}
	}

	/**
	 * The health change the locked player gets once their affection applied, and the health it requests
	 */
	private static computeLockedHealthChange(locked: Player, parameters: HealthEditValueParameters, weaponEnchantmentId: string | null): {
		lockedHealth: number;
		lockedMaxHealth: number;
		requestedHealth: number;
		share: HealthChange["share"];
	} {
		const lockedMaxHealth = locked.getMaxHealth();
		const lockedHealth = Math.min(locked.health, lockedMaxHealth);
		const change = applyAffectionToHealthChange({
			amount: parameters.amount,
			health: lockedHealth,
			maxHealth: lockedMaxHealth,
			affection: locked.getAffectionOfHealthChange(weaponEnchantmentId),
			reason: parameters.reason
		});
		return {
			lockedHealth,
			lockedMaxHealth,
			requestedHealth: lockedHealth + change.amount,
			share: change.share
		};
	}

	/**
	 * Apply a health delta to the player, changed by their affection
	 * @param parameters
	 * @param missionHealthParameter
	 */
	private async applyHealthDelta(parameters: HealthEditValueParameters, missionHealthParameter: MissionHealthParameter): Promise<HealthChange> {
		let change: HealthChange = { applied: 0 };
		const weaponEnchantmentId = parameters.amount > 0 ? await this.getSofteningWeaponEnchantmentId("healingMultiplier") : null;
		const applyChange = (locked: Player): number => {
			const {
				lockedHealth, lockedMaxHealth, requestedHealth, share
			} = Player.computeLockedHealthChange(locked, parameters, weaponEnchantmentId);
			locked.health = MathUtils.clamp(requestedHealth, 0, lockedMaxHealth);
			change = {
				applied: locked.health - lockedHealth,
				...share ? { share } : {}
			};
			return (requestedHealth > lockedMaxHealth && !missionHealthParameter.overHealCountsForMission
				? lockedMaxHealth
				: Math.max(requestedHealth, 0)) - lockedHealth;
		};
		if (parameters.amount > 0 && missionHealthParameter.shouldPokeMission) {
			let lockedDifference = 0;
			await this.mutateWithMission(parameters.response, {
				missionId: "earnLifePoints",
				count: () => lockedDifference
			}, locked => {
				lockedDifference = applyChange(locked);
			});
			return change;
		}
		await this.mutateLocked(locked => {
			applyChange(locked);
		});
		return change;
	}

	/**
	 * Check if the player has started to play by checking its effectId
	 * @returns true if the player has started to play
	 */
	public hasStartedToPlay(): boolean {
		return this.effectId !== Effect.NOT_STARTED.id;
	}

	/**
	 * Mark that the player has eaten a meal now
	 */
	public eatMeal(): void {
		this.lastMealAt = new Date();
	}

	/**
	 * Check if the player can eat a meal now
	 */
	public canEat(): boolean {
		return !this.lastMealAt || this.lastMealAt.valueOf() + PlayersConstants.MEAL_COOLDOWN < Date.now();
	}

	/**
	 * Timestamp (ms) at which the player will be able to eat again. Returns `Date.now()` if already available.
	 */
	public nextMealAvailableAt(): number {
		if (!this.lastMealAt) {
			return Date.now();
		}
		return this.lastMealAt.valueOf() + PlayersConstants.MEAL_COOLDOWN;
	}

	/**
	 * Timestamp (ms) at which any bed (home, apartment or inn room) heals the player again. Returns 0 if never used.
	 */
	public nextBedAvailableAt(): number {
		return this.lastBedUsedAt ? this.lastBedUsedAt.valueOf() + HomeConstants.BED_COOLDOWN_MS : 0;
	}

	/**
	 * Set the health of the player without any check or other operation
	 * @param health
	 */
	public setHealthNoCheck(health: number): void {
		this.health = health;
	}
}

/**
 * This class is used to store information about players
 */
export class Players {
	private static readonly registrations = new Map<string, Promise<Player>>();

	/**
	 * Start a new week of time potions for every player
	 */
	static async resetTimePotionsCookedThisWeek(): Promise<void> {
		await Player.update({ timePotionsCookedThisWeek: 0 }, { where: { timePotionsCookedThisWeek: { [Op.gt]: 0 } } });
	}

	/**
	 * Get or create a player
	 * @param keycloakId
	 */
	static async getOrRegister(keycloakId: string): Promise<Player> {
		const inFlight = this.registrations.get(keycloakId);
		if (inFlight) {
			return inFlight;
		}

		const registration = Player.findOrCreate({ where: { keycloakId } }).then(([player]): Player => player);
		this.registrations.set(keycloakId, registration);
		try {
			return await registration;
		}
		finally {
			this.registrations.delete(keycloakId);
		}
	}

	/**
	 * Get a player by guildId
	 * @param guildId
	 */
	static getByGuild(guildId: number): Promise<Player[]> {
		return Promise.resolve(Player.findAll(
			{
				where: { guildId },
				order: [
					["score", "DESC"],
					["level", "DESC"]
				]
			}
		));
	}

	/**
	 * Get a player by keycloakId
	 * @param keycloakId
	 */
	static getByKeycloakId(keycloakId: string): Promise<Player | null> {
		return Promise.resolve(Player.findOne(
			{ where: { keycloakId } }
		));
	}

	/**
	 * Among accounts, the players who started the adventure
	 */
	static getStartedByKeycloakIds(keycloakIds: string[]): Promise<Player[]> {
		return Promise.resolve(Player.findAll({
			where: {
				keycloakId: { [Op.in]: keycloakIds },
				effectId: { [Op.ne]: Effect.NOT_STARTED.id }
			}
		}));
	}

	/**
	 * Manage a player parameter to get the interesting player
	 * @param askedPlayer
	 * @param originalPlayer
	 */
	static async getAskedPlayer(askedPlayer: {
		keycloakId?: string;
		rank?: number;
	}, originalPlayer: Player): Promise<Player | null> {
		return askedPlayer.keycloakId
			? askedPlayer.keycloakId === originalPlayer.keycloakId
				? originalPlayer
				: await Players.getByKeycloakId(askedPlayer.keycloakId)
			: askedPlayer.rank
				? await Players.getByRank(askedPlayer.rank)
				: originalPlayer;
	}

	/**
	 * Get the rank of a player
	 * @param playerId
	 */
	static async getRankById(playerId: number): Promise<number> {
		return await this.getRank(playerId, Constants.RANK_TYPES.SCORE);
	}

	/**
	 * Get the weekly rank of a player
	 * @param playerId
	 */
	static async getWeeklyRankById(playerId: number): Promise<number> {
		return await this.getRank(playerId, Constants.RANK_TYPES.WEEKLY_SCORE);
	}

	/**
	 * Get the weekly rank of a player
	 * @param playerId
	 */
	static async getLastSeasonGloryRankById(playerId: number): Promise<number> {
		return await this.getRank(playerId, Constants.RANK_TYPES.LAST_SEASON_GLORY);
	}

	/**
	 * Get the glory rank of a player
	 * @param playerId
	 */
	static async getGloryRankById(playerId: number): Promise<number> {
		return await this.getRank(playerId, Constants.RANK_TYPES.GLORY);
	}

	/**
	 * Get the rank of a player related to a specific type of value
	 * @param playerId
	 * @param rankType
	 */
	static async getRank(playerId: number, rankType: string): Promise<number> {
		const condition = rankType === Constants.RANK_TYPES.GLORY ? `WHERE fightCountdown <= ${FightConstants.FIGHT_COUNTDOWN_MAXIMAL_VALUE}` : "";
		const orderBy = rankType === Constants.RANK_TYPES.GLORY ? "(attackGloryPoints + defenseGloryPoints)" : rankType;
		const query = `SELECT ranking
		               FROM (SELECT id, RANK() OVER (ORDER BY ${orderBy} desc, level desc) ranking
		                     FROM players ${condition}) subquery
		               WHERE subquery.id = ${playerId}`;
		return ((await getModelSequelize(Player).query(query))[0][0] as {
			ranking: number;
		}).ranking;
	}

	/**
	 * Get the number of players that are considered playing the game
	 * @param weekOnly Get of the current week only
	 */
	static async getNumberOfPlayingPlayers(weekOnly: boolean): Promise<number> {
		const query = `SELECT COUNT(*) as nbPlayers
		               FROM players
		               WHERE players.${weekOnly ? "weeklyScore" : "score"}
			                     > ${Constants.MINIMAL_PLAYER_SCORE}`;
		const queryResult = await getModelSequelize(Player).query(query);
		return (queryResult[0][0] as {
			nbPlayers: number;
		}).nbPlayers;
	}

	/**
	 * Get the number of players that are considered playing the game
	 */
	static async getNumberOfFightingPlayers(): Promise<number> {
		const query = `SELECT COUNT(*) as nbPlayers
		               FROM players
		               WHERE players.fightCountdown
			                     <= ${FightConstants.FIGHT_COUNTDOWN_MAXIMAL_VALUE}`;
		const queryResult = await getModelSequelize(Player).query(query);
		return (queryResult[0][0] as {
			nbPlayers: number;
		}).nbPlayers;
	}

	/**
	 * Get the players in the list of Ids that will be printed into the top at the given page
	 * @param minRank
	 * @param maxRank
	 * @param weekOnly Get from the current week only
	 */
	static async getPlayersTop(minRank: number, maxRank: number, weekOnly: boolean): Promise<Player[]> {
		const restrictionsTopEntering = weekOnly
			? {
				weeklyScore: {
					[Op.gt]: Constants.MINIMAL_PLAYER_SCORE
				}
			}
			: {
				score: {
					[Op.gt]: Constants.MINIMAL_PLAYER_SCORE
				}
			};
		return await Player.findAll({
			where: {
				...restrictionsTopEntering
			},
			order: [
				[weekOnly ? "weeklyScore" : "score", "DESC"],
				["level", "DESC"]
			],
			limit: maxRank - minRank + 1,
			offset: minRank - 1
		});
	}

	/**
	 * Get the players that will be printed into the glory top at the given page
	 * @param minRank
	 * @param maxRank
	 */
	static async getPlayersGloryTop(minRank: number, maxRank: number): Promise<Player[]> {
		const restrictionsTopEntering = {
			fightCountdown: {
				[Op.lte]: FightConstants.FIGHT_COUNTDOWN_MAXIMAL_VALUE
			}
		};
		return await Player.findAll({
			where: {
				[Op.and]: {
					...restrictionsTopEntering
				}
			},
			order: [
				[Sequelize.literal("(attackGloryPoints + defenseGloryPoints)"), "DESC"],
				["level", "DESC"]
			],
			limit: maxRank - minRank + 1,
			offset: minRank - 1
		});
	}


	/**
	 * Get the player with the given rank
	 * @param rank
	 */
	static async getByRank(rank: number): Promise<Player | null> {
		const query = `SELECT *
		               FROM (SELECT *,
		                            RANK() OVER (ORDER BY score desc, level desc)       rank,
		                            RANK() OVER (ORDER BY weeklyScore desc, level desc) weeklyRank
		                     FROM players) subquery
		               WHERE subquery.rank = :rank`;
		const res = await getModelSequelize(Player).query(query, {
			replacements: { rank },
			type: QueryTypes.SELECT,
			mapToModel: true,
			model: Player
		});
		return res.length === 0 ? null : res[0];
	}

	/**
	 * Get the player with the given id
	 * @param id
	 */
	static async getById(id: number): Promise<Player> {
		const query = `SELECT *
		               FROM (SELECT *,
		                            RANK() OVER (ORDER BY score desc, level desc)       rank,
		                            RANK() OVER (ORDER BY weeklyScore desc, level desc) weeklyRank
		                     FROM players) subquery
		               WHERE subquery.id = :id`;
		const playerToReturn = (await getModelSequelize(Player).query<Player>(query, {
			replacements: { id },
			type: QueryTypes.SELECT
		}))[0] as Player;
		return await Players.getOrRegister(playerToReturn.keycloakId);
	}

	/**
	 * Get the mean of all points of the players
	 */
	static async getNbMeanPoints(): Promise<number> {
		const query = `SELECT AVG(score) as avg
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				avg: number;
			}[]>(await getModelSequelize(Player).query(query, {
				type: QueryTypes.SELECT
			})))[0].avg
		);
	}

	/**
	 * Get the mean of all weekly scores of the players
	 */
	static async getMeanWeeklyScore(): Promise<number> {
		const query = `SELECT AVG(weeklyScore) as avg
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				avg: number;
			}[]>(await getModelSequelize(Player).query(query, {
				type: QueryTypes.SELECT
			})))[0].avg
		);
	}

	/**
	 * Get the number of players who haven't started the adventure
	 */
	static async getNbPlayersHaventStartedTheAdventure(): Promise<number> {
		const query = `SELECT COUNT(*) as count
		               FROM players
		               WHERE effectId = "${Effect.NOT_STARTED.id}"`;
		return (<{
			count: number;
		}[]>(await getModelSequelize(Player).query(query, {
			type: QueryTypes.SELECT
		})))[0].count;
	}

	/**
	 * Get the number of players who have started the adventure
	 */
	static async getNbPlayersHaveStartedTheAdventure(): Promise<number> {
		const query = `SELECT COUNT(*) as count
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return (<{
			count: number;
		}[]>(await getModelSequelize(Player).query(query, {
			type: QueryTypes.SELECT
		})))[0].count;
	}

	/**
	 * Get the mean of all levels of the players
	 */
	static async getLevelMean(): Promise<number> {
		const query = `SELECT AVG(level) as avg
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				avg: number;
			}[]>(await getModelSequelize(Player).query(query, {
				type: QueryTypes.SELECT
			})))[0].avg
		);
	}

	/**
	 * Get the mean out of all money of the players
	 */
	static async getNbMeanMoney(): Promise<number> {
		const query = `SELECT AVG(money) as avg
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				avg: number;
			}[]>(await getModelSequelize(Player).query(query, {
				type: QueryTypes.SELECT
			})))[0].avg
		);
	}

	/**
	 * Get the sum of all money in the game
	 */
	static async getSumAllMoney(): Promise<number> {
		const query = `SELECT SUM(money) as sum
		               FROM players
		               WHERE score > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return (<{
			sum: number;
		}[]>(await getModelSequelize(Player).query(query, {
			type: QueryTypes.SELECT
		})))[0].sum;
	}

	/**
	 * Get the money of the richest player
	 */
	static async getRichestPlayer(): Promise<number> {
		const query = `SELECT MAX(money) as max
		               FROM players`;
		return (<{
			max: number;
		}[]>(await getModelSequelize(Player).query(query, {
			type: QueryTypes.SELECT
		})))[0].max;
	}

	/**
	 * Get the number of players with the given class
	 * @param classEntity
	 */
	static async getNbPlayersWithClass(classEntity: Class): Promise<number> {
		const query = `SELECT COUNT(*) as count
		               FROM players
		               WHERE class = :class
			             AND score
			               > ${Constants.MINIMAL_PLAYER_SCORE}`;
		return Math.round(
			(<{
				count: number;
			}[]>(await getModelSequelize(Player).query(query, {
				replacements: { class: classEntity.id },
				type: QueryTypes.SELECT
			})))[0].count
		);
	}

	/**
	 * Find the X players that are the closest in defense glory to a specific value
	 * @param player - the player that needs an opponent
	 * @param amountOfPlayersToRetrieve - the X amount of players
	 * @param offset - offset in case the found players are not enough and an offset search is necessary
	 */
	static async findPotentialOpponents(player: Player, amountOfPlayersToRetrieve: number, offset: number): Promise<Player[]> {
		return await Player.findAll({
			where: {
				id: { [Op.ne]: player.id },
				defenseGloryPoints: {
					[Op.ne]: null,
					[Op.between]: [
						player.attackGloryPoints - FightConstants.ELO.MAX_ELO_GAP,
						player.attackGloryPoints + FightConstants.ELO.MAX_ELO_GAP
					]
				},
				level: { [Op.gte]: FightConstants.REQUIRED_LEVEL }
			},
			order: [
				// Sort using the difference with the attack elo of the player
				[Sequelize.literal(`ABS(defenseGloryPoints - ${player.attackGloryPoints})`), "ASC"]
			],
			limit: amountOfPlayersToRetrieve,
			offset
		});
	}

	/**
	 * Find the X active players that are the closest in defense glory to a specific value.
	 * Active players are those whose startTravelDate is within the last two weeks, and who are not dead.
	 * @param player - the player that needs an opponent
	 * @param amountOfPlayersToRetrieve - the X amount of players
	 * @param offset - offset in case the found players are not enough and an offset search is necessary
	 */
	static async findActivePotentialOpponents(player: Player, amountOfPlayersToRetrieve: number, offset: number): Promise<Player[]> {
		const twoWeeksAgo = new Date(Date.now() - daysToMilliseconds(FightConstants.ACTIVE_PLAYER_TIME_LIMIT_DAYS));
		return await Player.findAll({
			where: {
				id: { [Op.ne]: player.id },
				defenseGloryPoints: {
					[Op.ne]: null,
					[Op.between]: [
						player.attackGloryPoints - FightConstants.ELO.MAX_ELO_GAP,
						player.attackGloryPoints + FightConstants.ELO.MAX_ELO_GAP
					]
				},
				level: { [Op.gte]: FightConstants.REQUIRED_LEVEL },
				startTravelDate: { [Op.gte]: twoWeeksAgo },

				// A dead player does not play until they respawn, whatever their travel dates say
				effectId: { [Op.ne]: Effect.DEAD.id }
			},
			order: [
				// Sort using the difference with the attack elo of the player
				[Sequelize.literal(`ABS(defenseGloryPoints - ${player.attackGloryPoints})`), "ASC"]
			],
			limit: amountOfPlayersToRetrieve,
			offset
		});
	}
}

/**
 * A new character starts with a full health bar, which depends on its starting class and level (#5070)
 */
function getStartingHealth(): number {
	const {
		CLASS, LEVEL
	} = PlayersConstants.PLAYER_DEFAULT_VALUES;
	const startingClass = ClassDataController.instance.getById(CLASS);
	if (!startingClass) {
		throw new Error(`Starting class ${CLASS} not found`);
	}
	return startingClass.getMaxHealthValue(LEVEL);
}

/**
 * Init the model
 * @param sequelize
 */
export function initModel(sequelize: Sequelize): void {
	Player.init({
		id: {
			type: DataTypes.INTEGER,
			primaryKey: true,
			autoIncrement: true
		},
		keycloakId: {
			type: DataTypes.STRING(64) // eslint-disable-line new-cap
		},
		health: {
			type: DataTypes.INTEGER,
			defaultValue: getStartingHealth()
		},
		karma: {
			type: DataTypes.INTEGER,
			defaultValue: EntityConstants.DEFAULT_VALUES.KARMA
		},
		debt: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false,
			defaultValue: 0
		},
		deathEffectId: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: true,
			defaultValue: null
		},
		deathEffectLostTime: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false,
			defaultValue: 0
		},
		convalescenceNotified: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: true
		},
		recentRepairBills: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false,
			defaultValue: ""
		},
		fightPointsLost: {
			type: DataTypes.INTEGER,
			defaultValue: EntityConstants.DEFAULT_VALUES.FIGHT_POINTS_LOST
		},
		score: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.SCORE
		},
		weeklyScore: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.WEEKLY_SCORE
		},
		kingChallengeTier: {
			type: DataTypes.TINYINT.UNSIGNED,
			allowNull: false,
			defaultValue: 0
		},
		defensePersonality: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: true,
			defaultValue: null
		},
		level: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.LEVEL
		},
		experience: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.EXPERIENCE
		},
		money: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.MONEY
		},
		tokens: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.TOKENS
		},
		class: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.CLASS
		},
		guildId: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.GUILD_ID
		},
		nextEvent: { type: DataTypes.INTEGER },
		pendingTimeGain: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: true,
			defaultValue: null
		},
		petId: { type: DataTypes.INTEGER },
		lastPetFree: {
			type: DataTypes.DATE,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.LAST_PET_FREE
		},
		effectId: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.EFFECT
		},
		effectEndDate: {
			type: DataTypes.DATE,
			defaultValue: new Date()
		},
		activityEndPending: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: false
		},
		affectionEndPending: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: false
		},
		effectDuration: {
			type: DataTypes.INTEGER,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.EFFECT_DURATION
		},
		affectionId: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false,
			defaultValue: Effect.NO_EFFECT.id
		},
		affectionStartDate: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		affectionEndDate: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		affectionLastsUntilTrigger: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: false
		},
		affectionHealthLost: {
			type: DataTypes.INTEGER,
			allowNull: false,
			defaultValue: 0
		},
		rationEatenAt: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		affectionInheritedFrom: {
			type: DataTypes.STRING(128), // eslint-disable-line new-cap
			allowNull: true,
			defaultValue: null
		},
		mapLinkId: { type: DataTypes.INTEGER },
		startTravelDate: {
			type: DataTypes.DATE,
			defaultValue: PlayersConstants.PLAYER_DEFAULT_VALUES.START_TRAVEL_DATE
		},
		insideCity: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		cityArrivalDate: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		lastActivityAt: {
			type: DataTypes.DATE,
			defaultValue: DataTypes.NOW
		},
		attackGloryPoints: {
			type: DataTypes.INTEGER,
			defaultValue: FightConstants.ELO.DEFAULT_ELO
		},
		defenseGloryPoints: {
			type: DataTypes.INTEGER,
			defaultValue: FightConstants.ELO.DEFAULT_ELO
		},
		guardGloryPoints: {
			type: DataTypes.INTEGER,
			allowNull: true,
			defaultValue: null
		},
		gloryPointsLastSeason: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		fightCountdown: {
			type: DataTypes.INTEGER,
			defaultValue: FightConstants.DEFAULT_FIGHT_COUNTDOWN
		},
		rage: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		banned: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		lastMealAt: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		cookingLevel: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		cookingExperience: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		lastBedUsedAt: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		lastGardenWatered: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		guildJoinedAt: {
			type: DataTypes.DATE,
			allowNull: true,
			defaultValue: null
		},
		furnacePosition: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		pinnedCookingRecipeId: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: true,
			defaultValue: null
		},
		timePotionsCookedThisWeek: {
			type: DataTypes.INTEGER,
			allowNull: false,
			defaultValue: 0
		},
		updatedAt: {
			type: DataTypes.DATE,
			defaultValue: moment()
				.format("YYYY-MM-DD HH:mm:ss")
		},
		createdAt: {
			type: DataTypes.DATE,
			defaultValue: moment()
				.format("YYYY-MM-DD HH:mm:ss")
		}
	}, {
		sequelize,
		tableName: "players",
		freezeTableName: true
	});

	Player.beforeSave(instance => {
		instance.updatedAt = moment()
			.toDate();
	});

	Player.afterSave((instance, options) => {
		if (!instance.mapLinkId || !MapLinkDataController.instance.getById(instance.mapLinkId)) {
			// No resolvable map link: nothing to notify, and getTravelDataSimplified would throw on the missing link.
			return;
		}

		scheduleAfterCommit(() => dispatchOrRescheduleArrivalNotification(instance), error => {
			CrowniclesLogger.errorWithObj("Error while handling notifications", error);
		}, options.transaction);
	});
}

export default Player;
