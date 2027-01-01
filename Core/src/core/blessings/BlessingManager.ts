import {
	GlobalBlessing, GlobalBlessings
} from "../database/game/models/GlobalBlessing";
import {
	BlessingConstants, BlessingType
} from "../../../../Lib/src/constants/BlessingConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { PacketUtils } from "../utils/PacketUtils";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { BlessingAnnouncementPacket } from "../../../../Lib/src/packets/announcements/BlessingAnnouncementPacket";
import { MqttTopicUtils } from "../../../../Lib/src/utils/MqttTopicUtils";
import { botConfig } from "../../bootstrap";
import { crowniclesInstance } from "../../app";
import {
	datesAreOnSameDay, dateToMs, daysToMilliseconds, getTodayMidnight, getTomorrowMidnight, hoursToMilliseconds, millisecondsToDays, millisecondsToHours, minutesToMilliseconds, msDiff, nowMs
} from "../../../../Lib/src/utils/TimeUtils";
import {
	asHours, asMinutes, Day
} from "../../../../Lib/src/types/TimeTypes";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../database/game/models/PlayerMissionsInfo";
import {
	Op, Transaction
} from "sequelize";
import {
	DailyMission, DailyMissions
} from "../database/game/models/DailyMission";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	Player, Players
} from "../database/game/models/Player";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { SkyAsteroid } from "../../../../Lib/src/types/SkyEvent";
import { grazerPoolShare } from "../sky/SkyPlanning";
import { scheduleAfterCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import {
	getCurrentTransaction, MissingLockContextError
} from "../../../../Lib/src/locks/CLSNamespace";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";

const FORCED_BLESSING_DURATION_HOURS = asHours(12);

/**
 * What fills the pool
 */
type PoolShare = {
	amount: number;

	/** Keycloak ID of the player giving it, or what triggers the blessing when nobody does */
	contributor: string;
};

/**
 * Money a player gives to the Echo Stones
 */
type Offering = PoolShare & {

	/** Times the money weighs in the pool, more than once while a grazer makes the Echo Stones vibrate */
	weight?: number;
};

/**
 * Who triggered a blessing, and whether they had completed their daily mission by then
 */
type BlessingTrigger = {
	keycloakId: string;
	hadCompletedMission: boolean;
};

/** Total amount given by each player (keycloakId -> amount) */
type Contributions = Map<string, number>;

type ContributionsChange = (contributions: Contributions) => void;

/**
 * The pool as a transaction changes it. Nobody else sees it before the commit, and a rollback forgets it
 */
type ChangingPool = {
	rank: number; // Order in which the change took the lock of the pool
	blessing: Locked<GlobalBlessing>;
	contributions: Contributions;
	contributionsChanges: ContributionsChange[];

	/** Who filled the pool, once this change completed it or ended its blessing */
	completedPoolContributions?: Contributions;
};

/**
 * Singleton manager for global blessing state.
 * Handles pool contributions, blessing activation, expiry, and dynamic pricing.
 */
export class BlessingManager {
	private static instance: BlessingManager;

	/** Last committed state of the pool */
	private committedBlessing: GlobalBlessing | null = null;

	/**
	 * In-memory tracker of the committed contributions for the current pool cycle.
	 * Resets when a blessing is triggered or pool expires.
	 */
	private committedContributions: Contributions = new Map();

	/** Rank of the last change which took the lock of the pool */
	private lastRank = 0;

	/** Rank of the change which left the pool in its last committed state */
	private committedRank = 0;

	private readonly changingPools = new WeakMap<Transaction, ChangingPool>();

	/** Who filled the pool of the running blessing: no one can contribute while it runs, so this is what is shown meanwhile. */
	private committedCompletedPool: Contributions = new Map();

	private expiryInterval: ReturnType<typeof setInterval> | null = null;

	static getInstance(): BlessingManager {
		if (!BlessingManager.instance) {
			BlessingManager.instance = new BlessingManager();
		}
		return BlessingManager.instance;
	}

	/**
	 * The pool the current transaction is changing, if any
	 */
	private get changingPool(): ChangingPool | undefined {
		const transaction = getCurrentTransaction();
		return transaction && this.changingPools.get(transaction);
	}

	private get cachedBlessing(): GlobalBlessing | null {
		return this.changingPool?.blessing ?? this.committedBlessing;
	}

	private get contributionsTracker(): Contributions {
		return this.changingPool?.contributions ?? this.committedContributions;
	}

	private get completedPoolContributions(): Contributions {
		return this.changingPool?.completedPoolContributions ?? this.committedCompletedPool;
	}

	/**
	 * Change the pool under the lock of its row, which every change must go through: the change starts from the last
	 * committed pool, and the others only see it once it is committed
	 * @param change - Everything it does commits, or rolls back, along with the pool
	 */
	async withLockedPool<T>(change: (blessing: Locked<GlobalBlessing>) => Promise<T>): Promise<T> {
		const alreadyChanging = this.changingPool;
		if (alreadyChanging) {
			return await change(alreadyChanging.blessing);
		}
		return await GlobalBlessing.withLocked(async blessing => {
			const transaction = getCurrentTransaction();
			if (!transaction) {
				throw new MissingLockContextError("withLockedPool");
			}
			const pool: ChangingPool = {
				rank: ++this.lastRank, blessing, contributions: new Map(this.committedContributions), contributionsChanges: []
			};
			this.changingPools.set(transaction, pool);
			transaction.afterCommit(() => this.commitPool(pool));
			return await change(blessing);
		});
	}

	/**
	 * The lock may be taken by the next change slightly before this one is known to be committed: the contributions are
	 * changed again instead of being replaced, and the pool of an older change never replaces the one of a newer change
	 */
	private commitPool(pool: ChangingPool): void {
		if (pool.rank > this.committedRank) {
			this.committedRank = pool.rank;
			this.committedBlessing = pool.blessing;
		}
		pool.contributionsChanges.forEach(change => change(this.committedContributions));
		this.committedCompletedPool = pool.completedPoolContributions ?? this.committedCompletedPool;
	}

	/** The pool being changed, which every change must have locked first */
	private getChangingPoolUnderLock(): ChangingPool {
		const pool = this.changingPool;
		if (!pool) {
			throw new MissingLockContextError("getChangingPoolUnderLock");
		}
		return pool;
	}

	private changeContributionsUnderLock(change: ContributionsChange): void {
		const pool = this.getChangingPoolUnderLock();
		change(pool.contributions);
		pool.contributionsChanges.push(change);
	}

	/**
	 * Start a new cycle of offerings
	 * @param completedPool - Who filled the pool of the blessing which starts, nobody when none does
	 */
	private clearContributionsUnderLock(completedPool: Contributions = new Map()): void {
		this.changeContributionsUnderLock(contributions => contributions.clear());
		this.getChangingPoolUnderLock().completedPoolContributions = completedPool;
	}

	/**
	 * Initialize the manager by loading state from DB. Should be called on Core startup.
	 */
	async init(): Promise<void> {
		this.committedBlessing = await GlobalBlessings.get();
		await this.checkForExpiredBlessing();
		await this.checkForExpiredPool();

		// Rebuild contributions tracker from logs DB for the current pool cycle
		await this.rebuildContributionsTracker();

		// Periodically check for expired blessings/pools (every 5 minutes)
		if (this.expiryInterval) {
			clearInterval(this.expiryInterval);
		}
		this.expiryInterval = setInterval(() => {
			this.checkForExpiredBlessing()
				.then(() => this.checkForExpiredPool())
				.catch(e => CrowniclesLogger.errorWithObj("Error in blessing expiry check", e));
		}, minutesToMilliseconds(asMinutes(5)));
	}

	/**
	 * Rebuild the in-memory contributions tracker from the logs database.
	 * This ensures contributions are not lost across Core restarts.
	 */
	private async rebuildContributionsTracker(): Promise<void> {
		const lastBlessingTriggeredAt = this.cachedBlessing?.lastBlessingTriggeredAt;
		if (this.hasActiveBlessing() && lastBlessingTriggeredAt) {
			this.committedCompletedPool = await crowniclesInstance.logsDatabase.getContributionsOfCompletedPool(lastBlessingTriggeredAt);
		}
		if (!this.cachedBlessing?.poolStartedAt) {
			return;
		}
		this.committedContributions = await crowniclesInstance.logsDatabase.getContributionsSince(
			this.cachedBlessing.poolStartedAt
		);
	}

	/**
	 * Check if no blessing is currently active (missing cache, type NONE, no end date, or expired)
	 */
	private isBlessingInactive(): boolean {
		return !this.cachedBlessing
			|| this.cachedBlessing.activeBlessingType === BlessingType.NONE
			|| !this.cachedBlessing.blessingEndAt
			|| new Date() >= this.cachedBlessing.blessingEndAt;
	}

	/**
	 * Returns the currently active blessing type, or NONE
	 */
	getActiveBlessingType(): BlessingType {
		if (this.isBlessingInactive()) {
			return BlessingType.NONE;
		}
		return this.cachedBlessing!.activeBlessingType as BlessingType;
	}

	/**
	 * Check if a specific blessing type is currently active
	 */
	isActive(type: BlessingType): boolean {
		return this.getActiveBlessingType() === type;
	}

	/**
	 * Check if any blessing is currently active
	 */
	hasActiveBlessing(): boolean {
		return this.getActiveBlessingType() !== BlessingType.NONE;
	}

	/**
	 * Get current pool amount
	 */
	getPoolAmount(): number {
		return this.cachedBlessing?.poolAmount ?? 0;
	}

	/**
	 * Get current pool threshold
	 */
	getPoolThreshold(): number {
		return this.cachedBlessing?.poolThreshold ?? BlessingConstants.INITIAL_POOL_THRESHOLD;
	}

	/**
	 * Get the date when the current pool expires (poolStartedAt + POOL_EXPIRY_DAYS)
	 */
	getPoolExpiresAt(): Date {
		const startedAt = this.cachedBlessing?.poolStartedAt ?? new Date();
		return new Date(dateToMs(startedAt) + daysToMilliseconds(BlessingConstants.POOL_EXPIRY_DAYS));
	}

	/**
	 * Get blessing end date, if any
	 */
	getBlessingEndAt(): Date | null {
		return this.cachedBlessing?.blessingEndAt ?? null;
	}

	/**
	 * Get the keycloak ID of the player who last triggered a blessing
	 */
	getLastTriggeredByKeycloakId(): string | null {
		return this.cachedBlessing?.lastTriggeredByKeycloakId ?? null;
	}

	/**
	 * Check if a blessing was already triggered today
	 */
	private wasBlessingTriggeredToday(): boolean {
		const lastTriggered = this.cachedBlessing?.lastBlessingTriggeredAt;
		if (!lastTriggered) {
			return false;
		}
		return datesAreOnSameDay(lastTriggered, new Date());
	}

	/**
	 * Check if the oracle small event should appear.
	 * The oracle should NOT appear when:
	 * - A blessing is currently active
	 * - A blessing was already triggered today (max 1 per day)
	 */
	canOracleAppear(): boolean {
		return Boolean(this.cachedBlessing)
			&& !this.hasActiveBlessing()
			&& !this.wasBlessingTriggeredToday();
	}

	/**
	 * Whether a grazer can feed the pool: as with the oracle, there is at most one blessing a day, and an ended blessing
	 * must be closed first, for closing it empties the pool
	 */
	canSkyFeedPool(): boolean {
		return this.cachedBlessing?.activeBlessingType === BlessingType.NONE && !this.wasBlessingTriggeredToday();
	}

	/**
	 * Contribute money to the pool. Returns true if the pool was filled and a blessing triggered.
	 */
	async contribute({
		amount, contributor, weight = 1
	}: Offering): Promise<boolean> {
		if (!this.cachedBlessing) {
			return false;
		}

		return await this.withLockedPool(async blessing => {
			// Track contribution
			this.changeContributionsUnderLock(contributions => contributions.set(
				contributor,
				(contributions.get(contributor) ?? 0) + amount
			));

			// Log contribution
			const weightedAmount = amount * weight;
			crowniclesInstance.logsDatabase.logBlessingContribution({
				keycloakId: contributor,
				amount,
				newPoolAmount: blessing.poolAmount + weightedAmount
			}).then();

			return await this.fillPoolUnderLock(blessing, {
				amount: weightedAmount, contributor
			});
		});
	}

	/**
	 * Add to the pool the share a grazer brings, filling it and triggering a blessing when it overflows.
	 * No player gave it: it does not count in the contributions of anyone
	 * @param grazer - The closer it passed, the bigger its share of the threshold of the pool
	 */
	async contributeFromSky(grazer: SkyAsteroid): Promise<boolean> {
		if (!this.cachedBlessing) {
			return false;
		}
		return await this.withLockedPool(async blessing => await this.fillPoolUnderLock(blessing, {
			amount: Math.round(blessing.poolThreshold * grazerPoolShare(grazer.distanceLunar)),
			contributor: BlessingConstants.SKY_TRIGGER
		}));
	}

	/**
	 * Add a share to the pool. Returns true if the pool was filled and a blessing triggered.
	 */
	private async fillPoolUnderLock(blessing: Locked<GlobalBlessing>, share: PoolShare): Promise<boolean> {
		blessing.poolAmount += share.amount;
		if (blessing.poolAmount >= blessing.poolThreshold) {
			// Pool filled! Trigger blessing
			await this.triggerBlessingUnderLock(blessing, share);
			return true;
		}

		await blessing.save();
		return false;
	}

	/**
	 * Trigger a random blessing when the pool is filled
	 * @param blessing
	 * @param lastShare - The share which filled the pool
	 */
	private async triggerBlessingUnderLock(blessing: Locked<GlobalBlessing>, lastShare: PoolShare): Promise<void> {
		const triggeredByKeycloakId = lastShare.contributor;
		const blessingType = RandomUtils.randInt(1, BlessingConstants.TOTAL_BLESSING_TYPES + 1) as BlessingType;
		let durationHours = asHours(RandomUtils.randInt(BlessingConstants.MIN_DURATION_HOURS, BlessingConstants.MAX_DURATION_HOURS + 1));
		let blessingEnd = new Date(Date.now() + hoursToMilliseconds(durationHours));

		// Daily mission blessing must not span across two days to prevent doubling two different daily missions
		if (blessingType === BlessingType.DAILY_MISSION) {
			const endOfToday = getTomorrowMidnight();
			if (blessingEnd > endOfToday) {
				blessingEnd = endOfToday;
				durationHours = asHours(Math.max(1, Math.floor(millisecondsToHours(msDiff(dateToMs(endOfToday), nowMs())))));
			}
		}

		// Snapshot contribution stats before clearing
		const topContributor = this.getTopContributor();
		const totalContributors = this.contributionsTracker.size;

		// Calculate new threshold using dynamic pricing
		const currentThreshold = blessing.poolThreshold;
		const fillDurationMs = msDiff(nowMs(), dateToMs(blessing.poolStartedAt));
		const fillDurationDays = millisecondsToDays(fillDurationMs);
		const newThreshold = this.calculateNewThreshold(currentThreshold, fillDurationDays);

		// Update state
		blessing.activeBlessingType = blessingType;
		blessing.blessingEndAt = blessingEnd;
		blessing.lastTriggeredByKeycloakId = triggeredByKeycloakId;
		blessing.lastBlessingTriggeredAt = new Date();
		blessing.poolAmount = 0;
		blessing.poolThreshold = newThreshold;
		blessing.poolStartedAt = blessingEnd; // Next pool starts when blessing ends
		await blessing.save();

		// The completed pool's contributors stay on display while its blessing runs
		this.clearContributionsUnderLock(new Map(this.contributionsTracker));

		// Announced once the pool is committed: a rolled back change announces nothing
		const announcement = makePacket(BlessingAnnouncementPacket, {
			blessingType,
			triggeredByKeycloakId,
			durationHours,
			topContributorKeycloakId: topContributor?.keycloakId ?? "",
			topContributorAmount: topContributor?.amount ?? 0,
			totalContributors
		});
		scheduleAfterCommit(() => {
			this.announceBlessing(announcement);
			return Promise.resolve();
		}, error => CrowniclesLogger.errorWithObj("Blessing announcement failed", error));

		// Log activation
		crowniclesInstance.logsDatabase.logBlessingActivation({
			blessingType,
			triggeredByKeycloakId,
			poolThreshold: currentThreshold,
			durationHours
		}).then();

		// Apply one-time effects
		if (blessingType === BlessingType.DAILY_MISSION) {
			await this.scheduleRetroactiveDailyMission(triggeredByKeycloakId);
		}
	}

	/**
	 * Simulate what the new threshold would be if the pool were filled in `fillDurationDays` days.
	 * Uses the current threshold. Useful for testing dynamic pricing.
	 */
	simulateNewThreshold(fillDurationDays: Day): number {
		return this.calculateNewThreshold(this.cachedBlessing!.poolThreshold, fillDurationDays);
	}

	/**
	 * Calculate new threshold based on fill duration vs target.
	 * Clamps the change to MAX_THRESHOLD_STEP per cycle to prevent wild jumps.
	 */
	private calculateNewThreshold(currentThreshold: number, fillDurationDays: Day): number {
		/*
		 * ratio = targetDuration / actualDuration
		 * Fast fill -> ratio > 1 -> threshold increases
		 * Slow fill -> ratio < 1 -> threshold decreases
		 */
		const ratio = BlessingConstants.TARGET_FILL_DAYS / Math.max(fillDurationDays, 0.1);
		let newThreshold = Math.round(currentThreshold * ratio);

		// Clamp the delta to MAX_THRESHOLD_STEP to prevent wild jumps
		const delta = newThreshold - currentThreshold;
		if (Math.abs(delta) > BlessingConstants.MAX_THRESHOLD_STEP) {
			newThreshold = currentThreshold + Math.sign(delta) * BlessingConstants.MAX_THRESHOLD_STEP;
		}

		// Clamp to prevent extreme values
		newThreshold = Math.max(newThreshold, BlessingConstants.MIN_POOL_THRESHOLD);
		newThreshold = Math.min(newThreshold, BlessingConstants.MAX_POOL_THRESHOLD);

		return newThreshold;
	}

	/**
	 * Whether a blessing is over, but not closed yet
	 */
	private isBlessingToClose(): boolean {
		const blessing = this.cachedBlessing;
		if (!blessing?.blessingEndAt || blessing.activeBlessingType === BlessingType.NONE) {
			return false;
		}
		return new Date() >= blessing.blessingEndAt;
	}

	/**
	 * Check for and handle expired blessings (blessing duration over)
	 */
	private async checkForExpiredBlessing(): Promise<void> {
		if (!this.isBlessingToClose()) {
			return;
		}

		await this.withLockedPool(async blessing => {
			// Checked again on the locked pool
			if (!this.isBlessingToClose()) {
				return;
			}

			// Blessing expired — reset to collecting state
			const expiredType = blessing.activeBlessingType;
			this.resetPoolUnderLock(blessing);
			await blessing.save();

			// Log expiration
			crowniclesInstance.logsDatabase.logBlessingExpiration(expiredType, blessing.poolThreshold).then();
		});
	}

	/**
	 * Back to an empty pool collecting offerings, without any blessing
	 */
	private resetPoolUnderLock(blessing: Locked<GlobalBlessing>): void {
		blessing.activeBlessingType = BlessingType.NONE;
		blessing.blessingEndAt = null;
		blessing.poolAmount = 0;
		blessing.poolStartedAt = new Date();
		this.clearContributionsUnderLock();
	}

	/**
	 * Whether the pool was not filled in time
	 */
	private isPoolExpired(): boolean {
		if (!this.cachedBlessing || this.hasActiveBlessing()) {
			return false;
		}
		const poolAgeDays = millisecondsToDays(msDiff(nowMs(), dateToMs(this.cachedBlessing.poolStartedAt)));
		return poolAgeDays >= BlessingConstants.POOL_EXPIRY_DAYS;
	}

	/**
	 * Check for and handle expired pools (4-day timeout without filling)
	 */
	private async checkForExpiredPool(): Promise<void> {
		if (!this.isPoolExpired()) {
			return;
		}

		await this.withLockedPool(async blessing => {
			// Checked again on the locked pool: an offering may just have filled it
			if (!this.isPoolExpired()) {
				return;
			}

			// Pool expired without being filled — reset with reduced threshold
			const newThreshold = Math.max(
				Math.round(blessing.poolThreshold * BlessingConstants.EXPIRY_THRESHOLD_MULTIPLIER),
				BlessingConstants.MIN_POOL_THRESHOLD
			);
			blessing.poolAmount = 0;
			blessing.poolThreshold = newThreshold;
			blessing.poolStartedAt = new Date();
			this.clearContributionsUnderLock();
			await blessing.save();

			// Log pool expiration
			crowniclesInstance.logsDatabase.logBlessingPoolExpiration(newThreshold).then();
		});
	}

	/**
	 * Get the health potion multiplier (1 = no boost, 2 = x2)
	 */
	getHealthPotionMultiplier(): number {
		return this.isActive(BlessingType.HEAL_ALL) ? BlessingConstants.HEALTH_POTION_MULTIPLIER : 1;
	}

	/**
	 * Pay the retroactive daily mission bonus once the blessing is committed, hence visible to everyone: from then on, a
	 * player completing their mission gets the doubled reward by themself. Each player is paid in their own transaction,
	 * instead of locking all of them in the one of the offering
	 * @param triggeredByKeycloakId - Their own transaction already sees the blessing: a mission they complete later in it
	 * is doubled right away, so what they did before is read now
	 */
	private async scheduleRetroactiveDailyMission(triggeredByKeycloakId: string): Promise<void> {
		const player = await Players.getByKeycloakId(triggeredByKeycloakId);
		const missionInfo = player && await PlayerMissionsInfos.getOfPlayer(player.id);
		const trigger: BlessingTrigger = {
			keycloakId: triggeredByKeycloakId, hadCompletedMission: Boolean(missionInfo?.hasCompletedDailyMission())
		};
		scheduleAfterCommit(
			() => this.applyRetroactiveDailyMission(new Date(), trigger),
			error => CrowniclesLogger.errorWithObj("Retroactive daily mission bonus failed", error)
		);
	}

	/**
	 * Effect #9: Apply retroactive daily mission bonus to players who already completed today.
	 * Automatically gives the bonus to all eligible players — no manual claim needed.
	 * @param blessingStart - The players who completed their mission from then on already got the doubled reward
	 * @param trigger
	 */
	private async applyRetroactiveDailyMission(blessingStart: Date, trigger: BlessingTrigger): Promise<void> {
		const completedToday = await PlayerMissionsInfo.findAll({
			where: {
				lastDailyMissionCompleted: {
					[Op.gte]: getTodayMidnight(), [Op.lt]: blessingStart
				}
			}
		});

		if (completedToday.length === 0) {
			return;
		}

		const dailyMission = await DailyMissions.getOrGenerate();
		for (const { playerId } of completedToday) {
			try {
				await withLockedPlayerAndMissions(playerId, player => this.payDailyMissionAgainUnderLock(player, dailyMission, trigger));
			}
			catch (error) {
				CrowniclesLogger.errorWithObj(`Retroactive daily mission bonus of player ${playerId} failed`, error);
			}
		}
	}

	private async payDailyMissionAgainUnderLock(player: Locked<Player>, dailyMission: DailyMission, trigger: BlessingTrigger): Promise<void> {
		if (player.keycloakId === trigger.keycloakId && !trigger.hadCompletedMission) {
			return;
		}
		const discardedResponse: CrowniclesPacket[] = [];
		const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);

		await missionInfo.addGems(dailyMission.gemsToWin, player.keycloakId, NumberChangeReason.BLESSING);
		await player.addExperience({
			amount: dailyMission.xpToWin,
			response: discardedResponse,
			reason: NumberChangeReason.BLESSING
		});
		await player.addMoney({
			amount: Math.round(dailyMission.moneyToWin * Constants.MISSIONS.DAILY_MISSION_MONEY_MULTIPLIER),
			response: discardedResponse,
			reason: NumberChangeReason.BLESSING
		});
		await player.addScore({
			amount: Math.round(dailyMission.pointsToWin * Constants.MISSIONS.DAILY_MISSION_POINTS_MULTIPLIER),
			response: discardedResponse,
			reason: NumberChangeReason.BLESSING
		});
		await player.save();
	}

	/**
	 * Get the money boost multiplier (1.0 = no boost, 1.1 = +10%)
	 */
	getMoneyMultiplier(): number {
		return this.isActive(BlessingType.MONEY_BOOST) ? 1 + BlessingConstants.MONEY_BOOST_PERCENTAGE : 1;
	}

	/**
	 * Apply the money blessing multiplier once. Use the credited amount for display, not a second calculation.
	 */
	applyMoneyBlessing(amount: number): number {
		return amount > 0 ? Math.round(amount * this.getMoneyMultiplier()) : amount;
	}

	/**
	 * Get the score boost multiplier (1.0 = no boost, 1.1 = +10%)
	 */
	getScoreMultiplier(): number {
		return this.isActive(BlessingType.SCORE_BOOST) ? 1 + BlessingConstants.SCORE_BOOST_PERCENTAGE : 1;
	}

	/**
	 * Get the fight loot multiplier (1 = no boost, 4 = x4)
	 */
	getFightLootMultiplier(): number {
		return this.isActive(BlessingType.FIGHT_LOOT) ? BlessingConstants.FIGHT_LOOT_MULTIPLIER : 1;
	}

	/**
	 * Get the energy regen multiplier (1 = no boost, 2 = x2)
	 */
	getEnergyRegenMultiplier(): number {
		return this.isActive(BlessingType.ENERGY_REGEN) ? BlessingConstants.ENERGY_REGEN_MULTIPLIER : 1;
	}

	/**
	 * Get the pet love multiplier (1 = no boost, 2 = x2)
	 */
	getPetLoveMultiplier(): number {
		return this.isActive(BlessingType.PET_LOVE) ? BlessingConstants.PET_LOVE_MULTIPLIER : 1;
	}

	/**
	 * Get the daily mission reward multiplier (1 = no boost, 2 = x2)
	 */
	getDailyMissionMultiplier(): number {
		return this.isActive(BlessingType.DAILY_MISSION) ? BlessingConstants.DAILY_MISSION_MULTIPLIER : 1;
	}

	/**
	 * Check if rage should be amplified (effect #1)
	 */
	isRageAmplified(): boolean {
		return this.isActive(BlessingType.AMPLIFIED_RAGE);
	}

	/**
	 * Check if expedition tokens should have a bonus (effect #8)
	 */
	hasExpeditionTokenBonus(): boolean {
		return this.isActive(BlessingType.EXPEDITION_TOKEN);
	}

	/**
	 * Contributions shown for the blessing: the pool being filled, or the one that triggered the running blessing
	 */
	private shownContributions(): Map<string, number> {
		return this.hasActiveBlessing() ? this.completedPoolContributions : this.contributionsTracker;
	}

	/**
	 * Get the top contributor for the current pool cycle, or of the pool that triggered the running blessing
	 */
	getTopContributor(): {
		keycloakId: string; amount: number;
	} | null {
		const contributions = this.shownContributions();
		if (contributions.size === 0) {
			return null;
		}
		let topKeycloakId = "";
		let topAmount = 0;
		for (const [keycloakId, amount] of contributions) {
			if (amount > topAmount) {
				topKeycloakId = keycloakId;
				topAmount = amount;
			}
		}
		return {
			keycloakId: topKeycloakId, amount: topAmount
		};
	}

	/**
	 * Get the total number of unique contributors for the current pool cycle, or of the pool that triggered the running blessing
	 */
	getTotalContributors(): number {
		return this.shownContributions().size;
	}

	/**
	 * Discord posts the announcement in its channels; app players connected right now see it live.
	 */
	private announceBlessing(packet: BlessingAnnouncementPacket): void {
		PacketUtils.announce(packet, MqttTopicUtils.getDiscordBlessingAnnouncementTopic(botConfig.PREFIX));
		PacketUtils.broadcast(packet, MqttTopicUtils.getWebSocketBlessingAnnouncementTopic(botConfig.PREFIX));
	}

	// ==================== TEST COMMANDS ====================

	/**
	 * Force activate a specific blessing type (for test commands)
	 */
	async forceActivateBlessing(type: BlessingType, keycloakId: string): Promise<void> {
		if (!this.cachedBlessing) {
			return;
		}

		const blessingEnd = new Date(nowMs() + hoursToMilliseconds(FORCED_BLESSING_DURATION_HOURS));

		await this.withLockedPool(async blessing => {
			this.clearContributionsUnderLock();
			blessing.activeBlessingType = type;
			blessing.blessingEndAt = blessingEnd;
			blessing.lastTriggeredByKeycloakId = keycloakId;
			blessing.lastBlessingTriggeredAt = new Date();
			blessing.poolAmount = 0;
			blessing.poolStartedAt = blessingEnd;
			await blessing.save();
		});

		this.announceBlessing(makePacket(BlessingAnnouncementPacket, {
			blessingType: type,
			triggeredByKeycloakId: keycloakId,
			durationHours: FORCED_BLESSING_DURATION_HOURS,
			topContributorKeycloakId: keycloakId,
			topContributorAmount: 0,
			totalContributors: 0
		}));

		// Apply one-time effects
		if (type === BlessingType.DAILY_MISSION) {
			await this.scheduleRetroactiveDailyMission(keycloakId);
		}
	}

	/**
	 * Force reset the blessing state (for test commands)
	 */
	async forceReset(): Promise<void> {
		if (!this.cachedBlessing) {
			return;
		}

		await this.withLockedPool(async blessing => {
			this.resetPoolUnderLock(blessing);
			await blessing.save();
		});
	}

	/**
	 * Force set the pool amount (for test commands)
	 */
	async forceSetPool(amount: number): Promise<void> {
		if (!this.cachedBlessing) {
			return;
		}

		await this.withLockedPool(async blessing => {
			blessing.poolAmount = amount;
			await blessing.save();
		});
	}

	/**
	 * Force set the pool threshold (for test commands)
	 */
	async forceSetThreshold(amount: number): Promise<void> {
		if (!this.cachedBlessing) {
			return;
		}

		await this.withLockedPool(async blessing => {
			blessing.poolThreshold = amount;
			await blessing.save();
		});
	}

	/**
	 * Force set the pool started at date (for test commands)
	 */
	async forceSetPoolStartedAt(date: Date): Promise<void> {
		if (!this.cachedBlessing) {
			return;
		}

		await this.withLockedPool(async blessing => {
			blessing.poolStartedAt = date;
			await blessing.save();
		});
	}
}
