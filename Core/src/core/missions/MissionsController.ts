import Player from "../database/game/models/Player";
import { IMission } from "./IMission";
import MissionSlot, { MissionSlots } from "../database/game/models/MissionSlot";
import DailyMission, { DailyMissions } from "../database/game/models/DailyMission";
import {
	asHours,
	datesAreOnSameDay,
	getTodayMidnight,
	hoursToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { MissionDifficulty } from "./MissionDifficulty";
import { Campaign } from "./Campaign";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import {
	CrowniclesPacket,
	makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { MissionsExpiredPacket } from "../../../../Lib/src/packets/events/MissionsExpiredPacket";
import { crowniclesInstance } from "../../app";
import {
	Mission, MissionDataController
} from "../../data/Mission";
import { MissionsCompletedPacket } from "../../../../Lib/src/packets/events/MissionsCompletedPacket";
import {
	BaseMission, CompletedMission, MissionType
} from "../../../../Lib/src/types/CompletedMission";
import { FightActionController } from "../fights/actions/FightActionController";
import { MissionUtils } from "../../../../Lib/src/utils/MissionUtils";
import { MapLocationDataController } from "../../data/MapLocation";
import { BlessingManager } from "../blessings/BlessingManager";
import { creditMoneyUnderLock } from "../blessings/MoneyReward";
import { PetEntities } from "../database/game/models/PetEntity";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import {
	Locked, LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { assertUnderLock } from "../../../../Lib/src/locks/CLSNamespace";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { RecipeDiscoveryService } from "../cooking/RecipeDiscoveryService";
import { buildRecipesQuestPackets } from "../quests/CookingRecipesQuest";
import { RecipeDiscoverySource } from "../../../../Lib/src/constants/CookingConstants";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { importCompiledFolderExports } from "../utils/DynamicImportUtils";
import { missionInterface as defaultMissionInterface } from "./DefaultInterface";
import PlayerCookingRecipe from "../database/game/models/PlayerCookingRecipe";


type MissionPayout = Pick<MissionsCompletedPacket, "moneyBlessingBonus"> & { player: Player };

export type LockedPlayerMutation = (lockedPlayer: Player) => void;

/**
 * Asynchronous work run on the locked player once the mission updates are saved, in the same critical section
 */
export type LockedPlayerFollowUp = (lockedPlayer: Locked<Player>, response: CrowniclesPacket[]) => Promise<void>;

// Methods that overwrite a caller `Player` instance with a freshly locked row.
export const PLAYER_RESYNC_CALLERS = {
	UPDATE: "MissionsController.update",
	UPDATE_MULTIPLE: "MissionsController.updateMultiple",
	MUTATE_LOCKED: "Player.mutateLocked",
	ALTERATIONS: "PlayerAlterations.runUnderAlterationsLock"
} as const;

export type PlayerResyncCaller = typeof PLAYER_RESYNC_CALLERS[keyof typeof PLAYER_RESYNC_CALLERS];

export type MissionInformations = {
	missionId: string;

	/**
	 * Mission progress delta (or absolute value when `set` is true). Pass a
	 * function to defer the computation until the player row is locked — useful
	 * when the count depends on fields that may have been written by a
	 * concurrent transaction (e.g. the sum of attack + defense glory points).
	 * The function runs inside the lock, AFTER `applyOnLockedPlayer`.
	 */
	count?: number | ((lockedPlayer: Player) => number);
	params?: { [key: string]: unknown };
	set?: boolean;

	/**
	 * Optional mutation applied to the freshly-locked `Player` instance
	 * BEFORE the mission logic runs and BEFORE the lock-owned `.save()`.
	 *
	 * Use this when the caller's reason for triggering the mission is itself
	 * a player update (e.g. `lockedPlayer.money += amount` for `earnMoney`).
	 * Routing the mutation through this callback keeps the read-mutate-save
	 * sequence inside the same row lock, so the field cannot be clobbered
	 * by the re-fetch nor lost to a concurrent writer.
	 *
	 * Do NOT mutate the caller's player before invoking `update`; let this
	 * callback own the mutation. The caller instance is synchronized with
	 * the committed state before `update` resolves.
	 *
	 * @see https://github.com/Crownicles/Crownicles/issues/4207
	 */
	applyOnLockedPlayer?: LockedPlayerMutation;
};

/**
 * Mission update declared by a `Player` mutator: the mutation itself is owned by
 * the mutator and injected separately, so it must not be part of the declaration.
 */
export type MissionInformationsWithoutMutation = Omit<MissionInformations, "applyOnLockedPlayer">;

/**
 * Internal shape passed to all *UnderLock helpers once the optional `count`
 * function has been resolved against the locked player.
 */
type ResolvedMissionInformations = Omit<MissionInformations, "count"> & Required<Pick<MissionInformations, "params" | "set">> & { count: number };

export type GeneratedMission = {
	mission: Mission;
	index: number;
	variant: number;
};

type GenerateMissionPropertiesOptions = {
	mission?: Mission;
	daily?: boolean;
	player?: Player;
};

type SpecialMissionCompletion = {
	daily: boolean;
	campaign: boolean;
};

type MissionInterfaceModule = {
	missionInterface: IMission;
};

type MissionLockContext = {
	player: Player;
	missionInfo: PlayerMissionsInfo;
	dailyMission: DailyMission;
	response: CrowniclesPacket[];
};

/** A campaign unlock belongs to the completion batch already being built, not to a nested mission update. */
export type FirstDoseMissionTarget = CrowniclesPacket[] | {
	missionInfo: Locked<PlayerMissionsInfo>;
	completedMissions: CompletedMission[];
};

export class UnsavedPlayerChangesError extends Error {
	constructor(caller: PlayerResyncCaller, playerId: number, changedFields: string[]) {
		super(`${caller}: player ${playerId} has unsaved changes: ${changedFields.join(", ")}`);
		this.name = "UnsavedPlayerChangesError";
	}
}

/**
 * Reject a caller instance that is about to be overwritten by a freshly locked one:
 * its pending changes would be silently lost (#4207, #4817, #4829).
 */
export function assertPlayerHasNoPendingChanges(player: Player, caller: PlayerResyncCaller): void {
	const changedFields = player.changed();
	if (changedFields) {
		throw new UnsavedPlayerChangesError(caller, player.id, changedFields);
	}
}

export abstract class MissionsController {
	private static missionInterfaces: Map<string, IMission>;

	private static synchronizeCaller(player: Player, updatedPlayer: Player): Player {
		Object.assign(player, updatedPlayer);
		return player;
	}

	/**
	 * Load the interfaces of the missions, discovered from their files. The missions without one use the default interface
	 */
	static async loadMissionInterfaces(): Promise<void> {
		MissionsController.missionInterfaces = await importCompiledFolderExports(
			"core/missions/interfaces",
			(missionInterfaceModule: MissionInterfaceModule) => missionInterfaceModule.missionInterface
		);
	}

	static getMissionInterface(missionId: string): IMission {
		return MissionsController.missionInterfaces.get(missionId) ?? defaultMissionInterface;
	}

	/**
	 * havePotions is campaign-only. Re-read the slot: the mission that unlocked this recipe may just have assigned it.
	 * Outside a campaign reward, update synchronizes the caller with any experience and levels the dose earned.
	 */
	static async updateFirstDoseMissionUnderLock(player: Locked<Player>, target: FirstDoseMissionTarget, caller: Player = player): Promise<void> {
		assertUnderLock("MissionsController.updateFirstDoseMissionUnderLock");
		const campaign = await MissionSlots.getCampaignOfPlayer(player.id);
		if (campaign?.missionId !== "havePotions" || campaign.isCompleted()) {
			return;
		}
		const missionId = campaign.missionId;
		const count = await MissionsController.getMissionInterface(missionId).initialNumberDone(player, campaign.missionVariant);
		const update: ResolvedMissionInformations = {
			missionId, count, set: true, params: {}
		};
		if (Array.isArray(target)) {
			await bufferUntilCommit(target, async packets => {
				await MissionsController.update(caller, packets, update);
			});
			return;
		}
		await MissionsController.updateMissionUnderLock(campaign, update);
		target.completedMissions.push(...await Campaign.updatePlayerCampaign(campaign.isCompleted(), player, target.missionInfo));
	}

	/**
	 * Check and update the completed missions of the Player
	 * @param player
	 * @param missionSlots
	 * @param missionInfo
	 * @param response the response packets
	 * @param specialMissionCompletion
	 */
	static async checkCompletedMissionsUnderLock(
		player: Locked<Player>,
		missionSlots: MissionSlot[],
		missionInfo: Locked<PlayerMissionsInfo>,
		response: CrowniclesPacket[],
		specialMissionCompletion: SpecialMissionCompletion,
		dailyMission: DailyMission
	): Promise<Player> {
		assertUnderLock("MissionsController.checkCompletedMissionsUnderLock");
		const completedMissions = await MissionsController.completeAndUpdateMissionsUnderLock(player, missionSlots, missionInfo, specialMissionCompletion, dailyMission);
		if (completedMissions.length === 0) {
			return player;
		}
		const recipesKnownBefore = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
		const discoveredRecipes = await RecipeDiscoveryService.syncProgressionRecipes(
			player,
			RecipeDiscoverySource.CAMPAIGN_MILESTONE,
			Campaign.getAmountOfCampaignCompleted(missionInfo.getCampaignBlob()),
			{
				missionInfo, completedMissions
			}
		);
		const payout = await MissionsController.updatePlayerStats(player, missionInfo, completedMissions, response);
		player = payout.player;
		MissionsController.applyScoreBlessingToCompletedMissions(completedMissions);
		const nextCampaignMission = await MissionsController.getNextCampaignMission(player, completedMissions);
		response.push(makePacket(MissionsCompletedPacket, {
			missions: MissionsController.prepareBaseMissions(completedMissions),
			keycloakId: player.keycloakId,
			...payout.moneyBlessingBonus ? { moneyBlessingBonus: payout.moneyBlessingBonus } : {},
			...nextCampaignMission ? { nextCampaignMission } : {},
			...discoveredRecipes.length > 0 ? { discoveredRecipes } : {}
		}), ...await buildRecipesQuestPackets(player, recipesKnownBefore, discoveredRecipes));
		await MissionsController.giveCampaignPetRewards(completedMissions, player, response);
		return player;
	}

	/**
	 * Get the next campaign mission the player has to complete, so it can be shown right
	 * after a campaign reward. Returns undefined when no campaign mission was just completed
	 * or when the campaign is finished.
	 * @param player
	 * @param completedMissions
	 */
	private static async getNextCampaignMission(player: Player, completedMissions: CompletedMission[]): Promise<BaseMission | undefined> {
		if (!completedMissions.some(mission => mission.missionType === MissionType.CAMPAIGN)) {
			return undefined;
		}
		const campaignSlot = await MissionSlots.getCampaignOfPlayer(player.id);
		if (!campaignSlot || campaignSlot.isCompleted()) {
			return undefined;
		}
		return MissionsController.prepareMissionSlot(campaignSlot);
	}

	private static applyScoreBlessingToCompletedMissions(completedMissions: CompletedMission[]): void {
		const scoreMultiplier = BlessingManager.getInstance().getScoreMultiplier();
		for (const mission of completedMissions) {
			mission.pointsToWin = Math.round(mission.pointsToWin * scoreMultiplier);
		}
	}

	private static async giveCampaignPetRewards(
		completedMissions: CompletedMission[],
		player: Player,
		response: CrowniclesPacket[]
	): Promise<void> {
		for (const mission of completedMissions) {
			if (!mission.petRewardTypeId) {
				continue;
			}
			const pet = PetEntities.createPet(
				mission.petRewardTypeId,
				RandomUtils.crowniclesRandom.pick([PetConstants.SEX.MALE, PetConstants.SEX.FEMALE]),
				""
			);
			await pet.giveToPlayer(player, response);
		}
	}

	/**
	 * Handle the dailyStreak mission update when a daily mission is completed.
	 * Resets the streak if the player missed a day (last completion was not yesterday).
	 * @param context
	 * @param previousCompletion The daily mission completion before this one, as lastDailyMissionCompleted is already updated
	 */
	private static async handleDailyStreakMissionUnderLock(
		context: MissionLockContext,
		previousCompletion: Date | null
	): Promise<Player> {
		assertUnderLock("MissionsController.handleDailyStreakMissionUnderLock");
		const streakMission = (await MissionSlots.getOfPlayer(context.player.id)).find(slot => slot.missionId === "dailyStreak");
		if (!streakMission || streakMission.isCompleted()) {
			// Update the mission if the player doesn't have it or has already completed it
			return MissionsController.runSingleUpdateUnderLock(context, { missionId: "dailyStreak" });
		}

		// Check if the player completed the daily mission yesterday
		const today = getTodayMidnight();
		const yesterday = new Date(today);
		yesterday.setDate(yesterday.getDate() - 1);

		// Check the last completion date
		if (previousCompletion) {
			const lastCompletedDate = new Date(previousCompletion);

			// If the last completion was NOT yesterday and NOT today, reset the streak
			if (!datesAreOnSameDay(lastCompletedDate, yesterday) && !datesAreOnSameDay(lastCompletedDate, today)) {
				streakMission.numberDone = 0;
				await streakMission.save();
			}
		}

		// Update the dailyStreak mission
		return MissionsController.runSingleUpdateUnderLock(context, { missionId: "dailyStreak" });
	}

	/**
	 * Acquire the per-player mission lock (Player + PlayerMissionsInfo rows) and run
	 * `body` under it, resolving the current daily mission first.
	 *
	 * The daily mission is resolved BEFORE acquiring the lock: DailyMissions.getOrGenerate()
	 * can run a whole-table UPDATE on player_missions_info when the daily mission rolls
	 * over, which would otherwise execute inside this player's transaction and hold row
	 * locks on every player_missions_info row until commit — causing cascading
	 * ER_LOCK_WAIT_TIMEOUT (1205).
	 *
	 * A vanished locked row (LockedRowNotFoundError) is warn-and-skipped so fire-and-forget
	 * callers don't crash on a concurrently-deleted player.
	 * @param player
	 * @param caller identifier used in the skip warning
	 * @param body the work to run once the rows are locked
	 */
	private static async runUnderMissionLock(
		player: Player,
		caller: PlayerResyncCaller,
		body: (lockedPlayer: Player, lockedMissionInfo: PlayerMissionsInfo, dailyMission: DailyMission) => Promise<Player>
	): Promise<Player> {
		const dailyMission = await DailyMissions.getOrGenerate();
		await PlayerMissionsInfos.getOfPlayer(player.id);
		try {
			return await withLockedEntities(
				[
					Player.lockKey(player.id),
					PlayerMissionsInfo.lockKey(player.id)
				] as const,
				([lockedPlayer, lockedMissionInfo]) => body(lockedPlayer, lockedMissionInfo, dailyMission)
			);
		}
		catch (e) {
			if (e instanceof LockedRowNotFoundError) {
				CrowniclesLogger.warn(
					`${caller}: locked row vanished for player ${player.id} — skipping mission update`
				);
				return player;
			}
			throw e;
		}
	}

	/**
	 * Update all the mission of the user
	 * @param player
	 * @param response the response packets
	 * @param missionId
	 * @param count
	 * @param params
	 * @param set
	 */
	static async update(
		player: Player,
		response: CrowniclesPacket[],
		{
			missionId,
			count = 1,
			params = {},
			set = false,
			applyOnLockedPlayer
		}: MissionInformations
	): Promise<Player> {
		assertPlayerHasNoPendingChanges(player, PLAYER_RESYNC_CALLERS.UPDATE);
		const updatedPlayer = await MissionsController.runUnderMissionLock(
			player,
			PLAYER_RESYNC_CALLERS.UPDATE,
			(lockedPlayer, lockedMissionInfo, dailyMission) => MissionsController.runSingleUpdateUnderLock({
				player: lockedPlayer,
				missionInfo: lockedMissionInfo,
				dailyMission,
				response
			}, {
				missionId, count, params, set, applyOnLockedPlayer
			})
		);
		return MissionsController.synchronizeCaller(player, updatedPlayer);
	}

	private static runSingleUpdateUnderLock(
		context: MissionLockContext,
		missionInformation: MissionInformations
	): Promise<Player> {
		assertUnderLock("MissionsController.runSingleUpdateUnderLock");
		const {
			player, missionInfo, dailyMission, response
		} = context;
		missionInformation.applyOnLockedPlayer?.(player);
		const resolvedCount = typeof missionInformation.count === "function"
			? missionInformation.count(player)
			: missionInformation.count ?? 1;
		return MissionsController.runUpdateUnderLock(player, missionInfo, response, {
			...missionInformation,
			count: resolvedCount,
			params: missionInformation.params ?? {},
			set: missionInformation.set ?? false
		}, dailyMission);
	}

	private static async runUpdateUnderLock(
		player: Locked<Player>,
		missionInfo: Locked<PlayerMissionsInfo>,
		response: CrowniclesPacket[],
		info: ResolvedMissionInformations,
		dailyMission: DailyMission
	): Promise<Player> {
		const missionSlots = await MissionSlots.getOfPlayer(player.id);
		const previousDailyCompletion = missionInfo.lastDailyMissionCompleted;

		await MissionsController.handleExpiredMissionsUnderLock(player, missionSlots, response);
		const specialMissionCompletion = await MissionsController.updateMissionsCountsUnderLock(
			info, missionSlots, missionInfo, dailyMission
		);
		return MissionsController.completeCountedMissionsUnderLock({
			player, missionInfo, dailyMission, response
		}, missionSlots, specialMissionCompletion, previousDailyCompletion);
	}

	/**
	 * Reward the missions completed by the counts of an update, then progress the daily streak if it completed the daily mission.
	 * The streak goes last: its rewards update the missions again, which a later write of the slots read by this update would discard
	 * @param context
	 * @param missionSlots
	 * @param specialMissionCompletion
	 * @param previousDailyCompletion
	 */
	private static async completeCountedMissionsUnderLock(
		context: MissionLockContext,
		missionSlots: MissionSlot[],
		specialMissionCompletion: SpecialMissionCompletion,
		previousDailyCompletion: Date | null
	): Promise<Player> {
		assertUnderLock("MissionsController.completeCountedMissionsUnderLock");
		const {
			player, missionInfo, dailyMission, response
		} = context;
		const updated = await MissionsController.checkCompletedMissionsUnderLock(
			player, missionSlots, missionInfo, response, specialMissionCompletion, dailyMission
		);
		await updated.save();
		if (!specialMissionCompletion.daily) {
			return updated;
		}

		// The updates triggered by the rewards wrote the mission info through their own instance
		await missionInfo.reload();
		return MissionsController.handleDailyStreakMissionUnderLock({
			...context, player: updated
		}, previousDailyCompletion);
	}

	/**
	 * Update several missions triggered by a single game action in one atomic pass.
	 *
	 * All progress counts are applied to the player's CURRENT mission slots BEFORE
	 * any campaign progression happens: campaign completion is evaluated only once,
	 * after every count has been consumed. This guarantees that a campaign mission
	 * freshly assigned by completing a previous one cannot be retroactively completed
	 * by another mission update belonging to the same action.
	 *
	 * Example: finishing a dangerous expedition triggers `doExpeditions`,
	 * `longExpedition`, `dangerousExpedition` and `expeditionStreak`. If
	 * `doExpeditions` completes the current campaign mission and the next one is
	 * "complete a dangerous expedition", that new mission must NOT be completed by
	 * the very expedition that assigned it.
	 *
	 * @see https://github.com/Crownicles/Crownicles/issues/4379
	 * @param player
	 * @param response the response packets
	 * @param missionInformationsList the mission updates to apply together
	 * @param followUpUnderLock work committed with the mission updates, run once they are saved
	 */
	static async updateMultiple(
		player: Player,
		response: CrowniclesPacket[],
		missionInformationsList: MissionInformations[],
		followUpUnderLock?: LockedPlayerFollowUp
	): Promise<Player> {
		assertPlayerHasNoPendingChanges(player, PLAYER_RESYNC_CALLERS.UPDATE_MULTIPLE);
		const updatedPlayer = await MissionsController.runUnderMissionLock(
			player,
			PLAYER_RESYNC_CALLERS.UPDATE_MULTIPLE,
			(lockedPlayer, lockedMissionInfo, dailyMission) => followUpUnderLock
				? MissionsController.runBatchUpdateWithFollowUpUnderLock({
					player: lockedPlayer,
					missionInfo: lockedMissionInfo,
					dailyMission,
					response
				}, missionInformationsList, followUpUnderLock)
				: MissionsController.runBatchUpdateUnderLock(lockedPlayer, lockedMissionInfo, response, missionInformationsList, dailyMission)
		);
		return MissionsController.synchronizeCaller(player, updatedPlayer);
	}

	/**
	 * Run the batch, then its follow-up. A failing follow-up rolls the batch back with it,
	 * so the packets of both are only added to the response once committed.
	 */
	private static async runBatchUpdateWithFollowUpUnderLock(
		context: MissionLockContext,
		missionInformationsList: MissionInformations[],
		followUpUnderLock: LockedPlayerFollowUp
	): Promise<Player> {
		let batchUpdatedPlayer = context.player;
		await bufferUntilCommit(context.response, async batchResponse => {
			batchUpdatedPlayer = await MissionsController.runBatchUpdateUnderLock(context.player, context.missionInfo, batchResponse, missionInformationsList, context.dailyMission);
			await followUpUnderLock(batchUpdatedPlayer, batchResponse);
		});
		return batchUpdatedPlayer;
	}

	private static async runBatchUpdateUnderLock(
		player: Locked<Player>,
		missionInfo: Locked<PlayerMissionsInfo>,
		response: CrowniclesPacket[],
		missionInformationsList: MissionInformations[],
		dailyMission: DailyMission
	): Promise<Player> {
		const missionSlots = await MissionSlots.getOfPlayer(player.id);
		const previousDailyCompletion = missionInfo.lastDailyMissionCompleted;

		await MissionsController.handleExpiredMissionsUnderLock(player, missionSlots, response);

		const aggregatedCompletion: SpecialMissionCompletion = {
			daily: false,
			campaign: false
		};
		for (const missionInformations of missionInformationsList) {
			missionInformations.applyOnLockedPlayer?.(player);
			const resolvedCount = typeof missionInformations.count === "function"
				? missionInformations.count(player)
				: missionInformations.count ?? 1;
			const info: ResolvedMissionInformations = {
				missionId: missionInformations.missionId,
				count: resolvedCount,
				params: missionInformations.params ?? {},
				set: missionInformations.set ?? false,
				applyOnLockedPlayer: missionInformations.applyOnLockedPlayer
			};
			const completion = await MissionsController.updateMissionsCountsUnderLock(
				info, missionSlots, missionInfo, dailyMission
			);
			aggregatedCompletion.daily = aggregatedCompletion.daily || completion.daily;
			aggregatedCompletion.campaign = aggregatedCompletion.campaign || completion.campaign;
		}

		return MissionsController.completeCountedMissionsUnderLock({
			player, missionInfo, dailyMission, response
		}, missionSlots, aggregatedCompletion, previousDailyCompletion);
	}

	/**
	 * Complete and update the missions of a user
	 * @param player
	 * @param missionSlots
	 * @param specialMissionCompletion
	 */
	static async completeAndUpdateMissionsUnderLock(
		player: Locked<Player>,
		missionSlots: MissionSlot[],
		missionInfo: Locked<PlayerMissionsInfo>,
		specialMissionCompletion: SpecialMissionCompletion,
		dailyMission: DailyMission
	): Promise<CompletedMission[]> {
		assertUnderLock("MissionsController.completeAndUpdateMissionsUnderLock");
		const completedMissions: CompletedMission[] = [];
		const campaignCompleted = specialMissionCompletion.campaign
			|| Campaign.isCurrentMissionCompleted(missionSlots.find(mission => mission.isCampaign()), missionInfo);
		completedMissions.push(...await Campaign.updatePlayerCampaign(campaignCompleted, player, missionInfo));
		for (const mission of missionSlots.filter(mission => mission.isCompleted() && !mission.isCampaign())) {
			// The slots may have been read before a nested update (daily streak) which already rewarded this one
			if (await MissionSlot.destroy({ where: { id: mission.id } }) === 0) {
				continue;
			}
			completedMissions.push({
				...mission.toJSON(),
				missionType: MissionType.NORMAL,
				gemsToWin: 0 // Don't win gems in secondary missions
			});
			crowniclesInstance?.logsDatabase.logMissionFinished(player.keycloakId, mission.missionId, mission.missionVariant, mission.missionObjective)
				.then();
		}
		if (specialMissionCompletion.daily) {
			const blessingMultiplier = BlessingManager.getInstance().getDailyMissionMultiplier();
			completedMissions.push({
				...dailyMission.toJSON(),
				missionType: MissionType.DAILY,
				gemsToWin: Math.round(dailyMission.gemsToWin * blessingMultiplier),
				xpToWin: Math.round(dailyMission.xpToWin * blessingMultiplier),
				moneyToWin: Math.round(dailyMission.moneyToWin * Constants.MISSIONS.DAILY_MISSION_MONEY_MULTIPLIER * blessingMultiplier),
				pointsToWin: Math.round(dailyMission.pointsToWin * Constants.MISSIONS.DAILY_MISSION_POINTS_MULTIPLIER * blessingMultiplier)
			});
			crowniclesInstance?.logsDatabase.logMissionDailyFinished(player.keycloakId)
				.then();
		}

		await player.save();
		return completedMissions;
	}

	static async updatePlayerStats(player: Player, missionInfo: PlayerMissionsInfo, completedMissions: CompletedMission[], response: CrowniclesPacket[]): Promise<MissionPayout> {
		// Totalizer function to sum the values of the completed missions
		const totalizer = (mapper: (m: CompletedMission) => number): number => completedMissions.map(mapper)
			.reduce((a, b) => a + b);

		await missionInfo.addGems(totalizer(m => m.gemsToWin), player.keycloakId, NumberChangeReason.MISSION_FINISHED);

		player = await player.addExperience({
			amount: totalizer(m => m.xpToWin),
			response,
			reason: NumberChangeReason.MISSION_FINISHED
		});
		const { moneyBlessingBonus } = await creditMoneyUnderLock(player, {
			amount: totalizer(m => m.moneyToWin),
			response,
			reason: NumberChangeReason.MISSION_FINISHED
		});
		player = await player.addScore({
			amount: totalizer(m => m.pointsToWin),
			response,
			reason: NumberChangeReason.MISSION_FINISHED
		});
		await MissionsController.grantMissionTokens(player, completedMissions, response);

		return {
			player, ...moneyBlessingBonus ? { moneyBlessingBonus } : {}
		};
	}

	/**
	 * Grant the tokens of the completed missions, and lower each announced amount to what the token cap actually let through
	 */
	private static async grantMissionTokens(player: Player, completedMissions: CompletedMission[], response: CrowniclesPacket[]): Promise<void> {
		const rewardedMissions = completedMissions.filter(mission => (mission.tokensToWin ?? 0) > 0);
		const tokens = rewardedMissions.reduce((total, mission) => total + (mission.tokensToWin ?? 0), 0);
		if (tokens === 0) {
			return;
		}
		let remainingTokens = await player.addTokensAndGetActualGain({
			amount: tokens,
			response,
			reason: NumberChangeReason.MISSION_FINISHED
		});
		for (const mission of rewardedMissions) {
			const grantedTokens = Math.min(mission.tokensToWin ?? 0, remainingTokens);
			mission.tokensToWin = grantedTokens;
			remainingTokens -= grantedTokens;
		}
	}

	static async handleExpiredMissionsUnderLock(player: Locked<Player>, missionSlots: MissionSlot[], response: CrowniclesPacket[]): Promise<void> {
		assertUnderLock("MissionsController.handleExpiredMissionsUnderLock");
		const expiredMissions: MissionSlot[] = [];
		for (const mission of missionSlots) {
			// A mission completed in time is not failed, even when it is only rewarded after its expiry
			if (mission.hasExpired() && !mission.isCompleted()) {
				expiredMissions.push(mission);
				crowniclesInstance?.logsDatabase.logMissionFailed(player.keycloakId, mission.missionId, mission.missionVariant, mission.missionObjective)
					.then();
				await mission.destroy();
			}
		}
		if (expiredMissions.length === 0) {
			return;
		}

		response.push(makePacket(MissionsExpiredPacket, {
			missions: MissionsController.prepareMissionSlots(expiredMissions),
			keycloakId: player.keycloakId
		}));
		await player.save();
	}

	/**
	 * Prepare a mission to be sent to the front-end
	 * @param mission
	 */
	public static prepareMissionSlot(mission: MissionSlot): BaseMission {
		return this.prepareBaseMission(mission.toBaseMission());
	}

	public static prepareBaseMissions(missions: BaseMission[]): BaseMission[] {
		return missions.map(mission => this.prepareBaseMission(mission));
	}

	public static prepareBaseMission(baseMission: BaseMission): BaseMission {
		if (baseMission.expiresAt) {
			baseMission.expiresAt = new Date(baseMission.expiresAt).toString();
		}
		if (MissionUtils.isRequiredFightActionId(baseMission)) {
			baseMission.fightAction = FightActionController.variantToFightActionId(baseMission.missionVariant) ?? undefined;
		}
		if (MissionUtils.isRequiredMapLocationMapType(baseMission)) {
			baseMission.mapType = MapLocationDataController.instance.getById(baseMission.missionVariant)?.type;
		}
		return baseMission;
	}

	/**
	 * Prepare the missions to be sent to the front-end
	 * @param missionSlots
	 */
	public static prepareMissionSlots(missionSlots: MissionSlot[]): BaseMission[] {
		return missionSlots.map(mission => MissionsController.prepareMissionSlot(mission));
	}

	public static generateRandomDailyMissionProperties(): GeneratedMission {
		const mission = MissionDataController.instance.getRandomDailyMission();

		// Daily missions always return a valid GeneratedMission since daily=true bypasses difficulty filtering
		return this.generateMissionProperties(mission.id, MissionDifficulty.EASY, {
			mission,
			daily: true
		})!;
	}

	public static generateMissionProperties(missionId: string, difficulty: MissionDifficulty, {
		mission,
		daily = false,
		player
	}: GenerateMissionPropertiesOptions): GeneratedMission | null {
		let resolvedMission = mission;
		if (!resolvedMission) {
			resolvedMission = MissionDataController.instance.getById(missionId);
			if (!resolvedMission) {
				return null;
			}
		}
		const missionIndex = this.generateMissionIndex(resolvedMission, difficulty);
		const variant = this.getMissionInterface(resolvedMission.id)
			.generateRandomVariant(difficulty, player as Player);
		if (!daily) {
			if (missionIndex === null) {
				return null;
			}
			return {
				mission: resolvedMission,
				index: missionIndex,
				variant
			};
		}
		return {
			mission: resolvedMission,
			index: RandomUtils.crowniclesRandom.pick(resolvedMission.dailyIndexes!),
			variant
		};
	}

	public static async addMissionToPlayer(player: Player, missionId: string, difficulty: MissionDifficulty, mission?: Mission): Promise<MissionSlot> {
		const prop = this.generateMissionProperties(missionId, difficulty, {
			mission,
			daily: false,
			player
		})!;
		const missionData = MissionDataController.instance.getById(missionId)!;
		const missionSlot = await MissionSlot.create({
			playerId: player.id,
			missionId: prop.mission.id,
			missionVariant: prop.variant,
			missionObjective: missionData.objectives![prop.index],
			expiresAt: new Date(Date.now() + hoursToMilliseconds(asHours(missionData.expirations![prop.index]))),
			numberDone: await this.getMissionInterface(missionId)
				.initialNumberDone(player, prop.variant),
			gemsToWin: missionData.gems![prop.index],
			pointsToWin: missionData.points![prop.index],
			xpToWin: missionData.xp![prop.index],
			moneyToWin: missionData.money![prop.index]
		});
		const retMission = await MissionSlots.getById(missionSlot.id);
		crowniclesInstance?.logsDatabase.logMissionFound(player.keycloakId, retMission.missionId, retMission.missionVariant, retMission.missionObjective)
			.then();
		return retMission;
	}

	public static async addRandomMissionToPlayer(player: Player, difficulty: MissionDifficulty, exception = ""): Promise<MissionSlot> {
		const mission = MissionDataController.instance.getRandomMission(difficulty, exception);
		return await MissionsController.addMissionToPlayer(player, mission.id, difficulty, mission);
	}

	public static getRandomDifficulty(player: Player): MissionDifficulty {
		for (let i = Constants.MISSIONS.SLOTS_LEVEL_PROBABILITIES.length - 1; i >= 0; i--) {
			const probability = Constants.MISSIONS.SLOTS_LEVEL_PROBABILITIES[i];
			if (player.level >= probability.LEVEL) {
				const randomNumber = RandomUtils.crowniclesRandom.realZeroToOneExclusive();
				return randomNumber < probability.EASY
					? MissionDifficulty.EASY
					: randomNumber < probability.MEDIUM + probability.EASY
						? MissionDifficulty.MEDIUM
						: MissionDifficulty.HARD;
			}
		}

		return MissionDifficulty.EASY;
	}

	private static generateMissionIndex(mission: Mission, difficulty: MissionDifficulty): number | null {
		if (difficulty === MissionDifficulty.EASY && mission.canBeEasy()) {
			return RandomUtils.crowniclesRandom.pick(mission.difficulties!.easy!);
		}
		if (difficulty === MissionDifficulty.MEDIUM && mission.canBeMedium()) {
			return RandomUtils.crowniclesRandom.pick(mission.difficulties!.medium!);
		}
		if (difficulty === MissionDifficulty.HARD && mission.canBeHard()) {
			return RandomUtils.crowniclesRandom.pick(mission.difficulties!.hard!);
		}
		return null;
	}

	/**
	 * Update the count of the daily mission
	 * @param ctx
	 * @returns true if the daily mission is finished and needs to be said to the player
	 */
	private static async updateDailyMissionCountUnderLock(
		ctx: {
			missionInformation: ResolvedMissionInformations;
			missionInterface: IMission;
			missionInfo: Locked<PlayerMissionsInfo>;
			count: number;
			dailyMission: DailyMission;
		}
	): Promise<boolean> {
		assertUnderLock("MissionsController.updateDailyMissionCountUnderLock");
		const {
			missionInformation, missionInterface, missionInfo, count, dailyMission
		} = ctx;
		if (missionInfo.hasCompletedDailyMission()) {
			return false;
		}
		if (dailyMission.missionId !== missionInformation.missionId
			|| !missionInterface.areParamsMatchingVariantAndBlob(dailyMission.missionVariant, missionInformation.params, missionInfo.dailyMissionBlob)) {
			return false;
		}

		missionInfo.dailyMissionBlob = missionInterface.updateSaveBlob(dailyMission.missionVariant, missionInfo.dailyMissionBlob, missionInformation.params);

		if (missionInformation.set) {
			missionInfo.dailyMissionNumberDone = Math.max(missionInfo.dailyMissionNumberDone, count);
		}
		else {
			missionInfo.dailyMissionNumberDone += count;
		}
		missionInfo.dailyMissionNumberDone = Math.min(missionInfo.dailyMissionNumberDone, dailyMission.missionObjective);
		const completed = missionInfo.dailyMissionNumberDone >= dailyMission.missionObjective;
		if (completed) {
			/*
			 * Marked right away: the rewards of this update and of the daily streak update the missions again in this
			 * transaction (e.g. money for an earnMoney daily mission), which must not complete this daily mission twice
			 */
			missionInfo.lastDailyMissionCompleted = new Date();
		}
		await missionInfo.save();
		return completed;
	}

	private static async updateMissionsCountsUnderLock(
		missionInformation: ResolvedMissionInformations,
		missionSlots: MissionSlot[],
		missionInfo: Locked<PlayerMissionsInfo>,
		dailyMission: DailyMission
	): Promise<SpecialMissionCompletion> {
		assertUnderLock("MissionsController.updateMissionsCountsUnderLock");
		const missionInterface = this.getMissionInterface(missionInformation.missionId);
		const count = missionInformation.count ?? 1;
		const dailyCompleted = await this.updateDailyMissionCountUnderLock({
			missionInformation, missionInterface, missionInfo, count, dailyMission
		});
		return {
			daily: dailyCompleted,
			campaign: await this.checkMissionSlotsUnderLock(missionInterface, missionInformation, missionSlots)
		};
	}

	/**
	 * Updates the missions located in the mission slots of the player
	 * @param missionInterface
	 * @param missionInformations
	 * @param missionSlots
	 */
	private static async checkMissionSlotsUnderLock(missionInterface: IMission, missionInformations: ResolvedMissionInformations, missionSlots: MissionSlot[]): Promise<boolean> {
		assertUnderLock("MissionsController.checkMissionSlotsUnderLock");
		let completedCampaign = false;
		for (const mission of missionSlots.filter(missionSlot => missionSlot.missionId === missionInformations.missionId)) {
			const paramsMatch = missionInterface.areParamsMatchingVariantAndBlob(mission.missionVariant, missionInformations.params, mission.saveBlob);
			if (paramsMatch && !mission.hasExpired() && !mission.isCompleted()) {
				await this.updateMissionUnderLock(mission, missionInformations);
				completedCampaign = completedCampaign || mission.isCampaign() && mission.isCompleted();
			}

			// Update blob if mission is not completed AND either params match OR mission explicitly wants to always update blob
			if (this.shouldUpdateBlob(mission, paramsMatch, missionInterface.alwaysUpdateBlob ?? false)) {
				await this.updateBlobUnderLock(missionInterface, mission, missionInformations);
			}
		}
		return completedCampaign;
	}

	/**
	 * Determines if the mission blob should be updated
	 * @param mission The mission to check
	 * @param paramsMatch Whether the params match
	 * @param alwaysUpdateBlob Whether to always update the blob
	 * @returns true if the blob should be updated
	 */
	private static shouldUpdateBlob(mission: MissionSlot, paramsMatch: boolean, alwaysUpdateBlob: boolean): boolean {
		return !mission.isCompleted() && (paramsMatch || alwaysUpdateBlob);
	}

	/**
	 * Updates the mission blob if needed
	 * @param missionInterface
	 * @param mission
	 * @param missionInformations
	 */
	private static async updateBlobUnderLock(missionInterface: IMission, mission: MissionSlot, missionInformations: ResolvedMissionInformations): Promise<void> {
		assertUnderLock("MissionsController.updateBlobUnderLock");
		const saveBlob = missionInterface.updateSaveBlob(mission.missionVariant, mission.saveBlob, missionInformations.params);
		if (saveBlob !== mission.saveBlob) {
			mission.saveBlob = saveBlob;
			await mission.save();
		}
	}

	/**
	 * Updates the progression of the mission
	 * @param mission
	 * @param missionInformations
	 */
	private static async updateMissionUnderLock(mission: MissionSlot, missionInformations: ResolvedMissionInformations): Promise<void> {
		assertUnderLock("MissionsController.updateMissionUnderLock");
		const count = missionInformations.count ?? 1;
		mission.numberDone = Math.min(mission.missionObjective, missionInformations.set ? count : mission.numberDone + count);
		await mission.save();
	}
}
