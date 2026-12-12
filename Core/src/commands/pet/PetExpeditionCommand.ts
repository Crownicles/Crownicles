import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../../core/database/game/models/Player";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../../core/database/game/models/PlayerMissionsInfo";
import {
	PetEntities, PetEntity
} from "../../core/database/game/models/PetEntity";
import {
	PetExpedition, PetExpeditions
} from "../../core/database/game/models/PetExpedition";
import { PlayerTalismansManager } from "../../core/database/game/models/PlayerTalismans";
import { PetDataController } from "../../data/Pet";
import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	CommandPetExpeditionPacketReq,
	CommandPetExpeditionPacketRes,
	CommandPetExpeditionResolvePacketReq,
	CommandPetExpeditionResolvePacketRes,
	CommandPetExpeditionErrorPacket,
	ExpeditionData
} from "../../../../Lib/src/packets/commands/CommandPetExpeditionPacket";
import {
	generateExpeditionChoices,
	calculateEffectiveRisk,
	determineExpeditionOutcome
} from "../../core/expeditions/ExpeditionService";
import { validateExpeditionPrerequisites } from "../../core/expeditions/ExpeditionValidation";
import { applyExpeditionRewards } from "../../core/expeditions/ExpeditionRewardApplicator";
import { PendingExpeditionsCache } from "../../core/expeditions/PendingExpeditionsCache";
import { Maps } from "../../core/maps/Maps";
import { TravelTime } from "../../core/maps/TravelTime";
import { Badge } from "../../../../Lib/src/types/Badge";
import { crowniclesInstance } from "../../app";
import { LogsReadRequests } from "../../core/database/logs/LogsReadRequests";
import { ScheduledExpeditionNotifications } from "../../core/database/game/models/ScheduledExpeditionNotification";
import {
	buildCannotStartResponse,
	createExpeditionChoiceCollector,
	getGuildFoodInfo,
	handleActiveExpedition,
	setResolveExpeditionFunction
} from "../../core/expeditions/ExpeditionCollectorFactory";
import { BlessingManager } from "../../core/blessings/BlessingManager";
import { MissionsController } from "../../core/missions/MissionsController";
import { resetExpeditionStreakMission } from "../../core/missions/ExpeditionStreakUtils";
import { PlayerBadgesManager } from "../../core/database/game/models/PlayerBadges";
import { notifyQuestStepCompleted } from "../../core/quests/Quests";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import {
	LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { refuseIfBlocked } from "../../core/alterations/AlterationRefusal";

/**
 * Expedition log parameters
 */
interface ExpeditionLogParams {
	mapLocationId: number;
	locationType: string;
	durationMinutes: number;
	foodConsumed: number;
	rewardIndex: number;
	success: boolean;
}

/**
 * Extract expedition log parameters from expedition data and active expedition
 */
function extractExpeditionLogParams(
	expeditionData: ExpeditionData,
	activeExpedition: PetExpedition,
	success: boolean
): ExpeditionLogParams {
	return {
		mapLocationId: expeditionData.mapLocationId!,
		locationType: expeditionData.locationType,
		durationMinutes: expeditionData.durationMinutes,
		foodConsumed: activeExpedition.foodConsumed,
		rewardIndex: activeExpedition.rewardIndex,
		success
	};
}

/**
 * Update expedition-related missions based on outcome
 */
async function updateExpeditionMissions(
	player: Player,
	response: CrowniclesPacket[],
	expeditionData: ExpeditionData,
	expeditionSuccessful: boolean
): Promise<void> {
	if (!expeditionSuccessful) {
		await resetExpeditionStreakMission(player);
		return;
	}

	await MissionsController.updateMultiple(player, response, [
		{ missionId: "doExpeditions" },
		{
			missionId: "longExpedition",
			params: { durationMinutes: expeditionData.durationMinutes }
		},
		{
			missionId: "dangerousExpedition",
			params: { riskRate: expeditionData.riskRate }
		},
		{ missionId: "expeditionStreak" }
	]);
}

/**
 * Check and award expert expediteur badge if conditions are met
 */
async function checkAndAwardExpeditionBadge(
	player: Player,
	expeditionSuccessful: boolean
): Promise<string | undefined> {
	if (!expeditionSuccessful || await PlayerBadgesManager.hasBadge(player.id, Badge.EXPERT_EXPEDITEUR)) {
		return undefined;
	}

	const successfulExpeditions = await LogsReadRequests.countSuccessfulExpeditions(player.keycloakId);
	if (successfulExpeditions >= ExpeditionConstants.BADGE.EXPERT_EXPEDITEUR_THRESHOLD) {
		await PlayerBadgesManager.addBadge(player.id, Badge.EXPERT_EXPEDITEUR);
		return Badge.EXPERT_EXPEDITEUR;
	}
	return undefined;
}

/**
 * Finalize expedition: log completion, clean up scheduled notification, and mark as completed
 */
async function finalizeExpedition(
	player: Player,
	petEntity: PetEntity,
	activeExpedition: PetExpedition,
	expeditionData: ExpeditionData,
	expeditionSuccess: boolean,
	outcome: {
		rewards?: object;
		loveChange?: number;
	}
): Promise<void> {
	await ScheduledExpeditionNotifications.deleteByExpeditionId(activeExpedition.id);
	await PetExpeditions.completeExpedition(activeExpedition);

	crowniclesInstance.logsDatabase.logExpeditionComplete({
		keycloakId: player.keycloakId,
		petGameId: petEntity.id,
		params: extractExpeditionLogParams(expeditionData, activeExpedition, expeditionSuccess),
		rewards: outcome.rewards ?? null,
		loveChange: outcome.loveChange ?? 0
	}).then();
}

/**
 * Apply outcome effects: love change and rewards
 */
async function applyOutcomeEffects(
	outcome: ReturnType<typeof determineExpeditionOutcome>,
	player: Player,
	petEntity: PetEntity,
	response: CrowniclesPacket[],
	context: PacketContext
): Promise<void> {
	if (outcome.loveChange) {
		await petEntity.changeLovePoints({
			player,
			amount: outcome.loveChange,
			response,
			reason: NumberChangeReason.SMALL_EVENT
		});
	}
	await petEntity.save();

	if (outcome.rewards) {
		await applyExpeditionRewards(outcome.rewards, player, response, context);
	}
	await player.save();
}

/**
 * Calculate risk and determine expedition outcome
 */
async function calculateOutcome(
	petEntity: PetEntity,
	activeExpedition: PetExpedition,
	expeditionData: ExpeditionData,
	player: Player
): Promise<ReturnType<typeof determineExpeditionOutcome>> {
	const petModel = PetDataController.instance.getById(petEntity.typeId)!;
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	const foodRequired = ExpeditionConstants.FOOD_CONSUMPTION[activeExpedition.rewardIndex];

	const effectiveRisk = calculateEffectiveRisk({
		expedition: expeditionData,
		petModel,
		petTypeId: petEntity.typeId,
		petLovePoints: petEntity.lovePoints,
		foodConsumed: activeExpedition.foodConsumed,
		foodRequired
	});

	return determineExpeditionOutcome({
		effectiveRisk,
		expedition: expeditionData,
		rewardIndex: activeExpedition.rewardIndex,
		hasCloneTalisman: talismans.hasCloneTalisman,
		petTypeId: petEntity.typeId
	});
}

/**
 * Check basic requirements (talisman and pet)
 */
async function checkBasicRequirements(player: Player, hasTalisman: boolean): Promise<CommandPetExpeditionPacketRes | null> {
	if (!hasTalisman) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.NO_TALISMAN, false);
	}

	if (!player.petId) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.NO_PET, true);
	}

	const petEntity = await PetEntities.getById(player.petId);
	if (!petEntity) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.NO_PET, true);
	}

	return null;
}

/**
 * Check requirements to start a new expedition
 */
function checkStartRequirements(
	player: Player,
	petEntity: PetEntity,
	petModel: NonNullable<ReturnType<typeof PetDataController.instance.getById>>
): CommandPetExpeditionPacketRes | null {
	if (petEntity.lovePoints < ExpeditionConstants.REQUIREMENTS.MIN_LOVE_POINTS) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.INSUFFICIENT_LOVE, true, petEntity);
	}

	if (petEntity.getFeedCooldown(petModel) <= 0) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.PET_HUNGRY, true, petEntity);
	}

	if (!Maps.isOnContinent(player)) {
		return buildCannotStartResponse(ExpeditionConstants.ERROR_CODES.NOT_ON_CONTINENT, true, petEntity);
	}

	return null;
}

/**
 * Payload returned by {@link applyLockedResolveExpedition} when the
 * expedition was actually resolved inside the lock. Captures every
 * piece of state needed to build the response packet outside the
 * critical section.
 */
type ResolvedExpeditionPayload = {
	resolved: true;
	outcome: ReturnType<typeof determineExpeditionOutcome>;
	expeditionSuccess: boolean;
	expeditionData: ExpeditionData;
	petInfo: ReturnType<PetEntity["getBasicInfo"]>;
	badgeEarned: string | undefined;
	isFirstSuccessfulExpedition: boolean;
};

/**
 * Tell the player about the steps of the expedition talismans quest the expedition just completed
 */
async function notifyExpeditionQuestSteps(response: CrowniclesPacket[], player: Player, resolved: ResolvedExpeditionPayload): Promise<void> {
	if (resolved.isFirstSuccessfulExpedition) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.EXPEDITION_TALISMANS,
			stepId: "successfulExpedition"
		});
	}
	if (resolved.outcome.rewards?.cloneTalismanFound) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.EXPEDITION_TALISMANS,
			stepId: "cloneTalisman"
		});
	}
}

/**
 * In-lock body for `doResolveExpedition`. Re-validates that the
 * player still owns the same pet and that the active expedition row
 * still exists (no concurrent resolution happened) before mutating
 * any state. All side-effecting work — love change, reward
 * application, expedition cleanup, mission updates, badge award —
 * runs against the locked instances inside a single transaction.
 */
async function applyLockedResolveExpedition(
	response: CrowniclesPacket[],
	context: PacketContext,
	locked: {
		player: Player; pet: PetEntity;
	},
	expectedExpeditionId: number
): Promise<ResolvedExpeditionPayload | { resolved: false }> {
	const {
		player, pet
	} = locked;

	if (player.petId !== pet.id) {
		return { resolved: false };
	}

	const activeExpedition = await PetExpeditions.getActiveExpeditionForPlayer(player.id);
	if (!activeExpedition || activeExpedition.id !== expectedExpeditionId) {
		return { resolved: false };
	}

	const expeditionData = activeExpedition.toExpeditionData();

	const outcome = await calculateOutcome(pet, activeExpedition, expeditionData, player);

	await applyOutcomeEffects(outcome, player, pet, response, context);

	if (outcome.rewards) {
		outcome.rewards.money = BlessingManager.getInstance().applyMoneyBlessing(outcome.rewards.money);
		outcome.rewards.points = Math.round(outcome.rewards.points * BlessingManager.getInstance().getScoreMultiplier());
	}

	const expeditionSuccess = !outcome.totalFailure;

	// The completion log is written without being awaited, so the previous successes are counted before it
	const isFirstSuccessfulExpedition = expeditionSuccess && await LogsReadRequests.countSuccessfulExpeditions(player.keycloakId) === 0;
	await finalizeExpedition(player, pet, activeExpedition, expeditionData, expeditionSuccess, outcome);

	await updateExpeditionMissions(player, response, expeditionData, expeditionSuccess);

	const badgeEarned = await checkAndAwardExpeditionBadge(player, expeditionSuccess);

	return {
		resolved: true,
		outcome,
		expeditionSuccess,
		expeditionData,
		petInfo: pet.getBasicInfo(),
		badgeEarned,
		isFirstSuccessfulExpedition
	};
}

export default class PetExpeditionCommand {
	/**
	 * Check expedition status and requirements
	 * Opens either:
	 * - Expedition in progress view with recall option (ReactionCollectorPetExpedition)
	 * - Expedition choice menu (ReactionCollectorPetExpeditionChoice)
	 * - Error/status message for invalid states
	 */
	@commandRequires(CommandPetExpeditionPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async checkStatus(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandPetExpeditionPacketReq,
		context: PacketContext
	): Promise<void> {
		// Get player talismans
		const talismans = await PlayerTalismansManager.getOfPlayer(player.id);

		// Check basic requirements
		const basicCheckResult = await checkBasicRequirements(player, talismans.hasTalisman);
		if (basicCheckResult) {
			response.push(basicCheckResult);
			return;
		}

		const petEntity = (await PetEntities.getById(player.petId!))!;
		const petModel = PetDataController.instance.getById(petEntity.typeId)!;

		// Handle expedition in progress
		const activeExpedition = await PetExpeditions.getActiveExpeditionForPlayer(player.id);
		if (activeExpedition) {
			response.push(handleActiveExpedition(petEntity, activeExpedition, context));
			return;
		}

		// Looking at an expedition is always possible, sending the pet on one needs to act (not asleep nor jailed)
		if (await refuseIfBlocked(player, { action: BLOCKABLE_ACTIONS.PET_HANDLING }, response)) {
			return;
		}

		// Check expedition start requirements
		const startCheckResult = checkStartRequirements(player, petEntity, petModel);
		if (startCheckResult) {
			response.push(startCheckResult);
			return;
		}

		// All requirements met - show expedition choice
		const guildInfo = await getGuildFoodInfo(player, petModel);
		const expeditions = generateExpeditionChoices({
			mapLinkId: player.mapLinkId!,
			travelProgress: TravelTime.getTravelProgress(player)
		}, talismans.hasCloneTalisman);

		// Store expeditions in cache for later retrieval
		PendingExpeditionsCache.set(context.keycloakId!, expeditions);

		response.push(createExpeditionChoiceCollector({
			petEntity,
			expeditions,
			guildInfo,
			context
		}));
	}

	/**
	 * Internal method to resolve expedition - used by both the command and the finished collector
	 */
	static async doResolveExpedition(
		response: CrowniclesPacket[],
		player: Player,
		context: PacketContext
	): Promise<void> {
		// Cannot recall pet on PVE island (bug #3929) - must be on boat or main continent
		if (Maps.isOnPveIsland(player) && !Maps.isOnBoat(player)) {
			response.push(makePacket(CommandPetExpeditionErrorPacket, { errorCode: ExpeditionConstants.ERROR_CODES.CANNOT_RECALL_ON_ISLAND }));
			return;
		}

		// Outer fast-fail: validate prerequisites without locking.
		const validation = await validateExpeditionPrerequisites(player.id, player.petId);
		if (!validation.success) {
			response.push(makePacket(CommandPetExpeditionErrorPacket, { errorCode: validation.errorCode }));
			return;
		}

		const {
			activeExpedition, petEntity
		} = validation;

		/*
		 * Critical section: lock player + player missions info + pet so two concurrent
		 * `doResolveExpedition` calls (or a concurrent pet-free /
		 * sell / transfer) can't double-credit rewards or mutate a
		 * destroyed pet row. The active expedition is keyed by
		 * player.id, so locking the player serialises every
		 * resolution for that player.
		 */
		let resolved: ResolvedExpeditionPayload | { resolved: false };
		try {
			await PlayerMissionsInfos.getOfPlayer(player.id);
			resolved = await withLockedEntities(
				[
					Player.lockKey(player.id),
					PetEntity.lockKey(petEntity.id),
					PlayerMissionsInfo.lockKey(player.id)
				] as const,
				async ([lockedPlayer, lockedPet]) => await lockedPlayer.runWithTokenCapReference(() => applyLockedResolveExpedition(
					response,
					context,
					{
						player: lockedPlayer, pet: lockedPet
					},
					activeExpedition.id
				))
			);
		}
		catch (error) {
			if (error instanceof LockedRowNotFoundError) {
				response.push(makePacket(CommandPetExpeditionErrorPacket, { errorCode: ExpeditionConstants.ERROR_CODES.NO_PET }));
				return;
			}
			throw error;
		}

		if (!resolved.resolved) {
			response.push(makePacket(CommandPetExpeditionErrorPacket, { errorCode: ExpeditionConstants.ERROR_CODES.NO_EXPEDITION }));
			return;
		}

		response.push(makePacket(CommandPetExpeditionResolvePacketRes, {
			success: resolved.expeditionSuccess,
			...resolved.outcome,
			pet: resolved.petInfo,
			expedition: resolved.expeditionData,
			badgeEarned: resolved.badgeEarned
		}));
		await notifyExpeditionQuestSteps(response, player, resolved);
	}

	/**
	 * Resolve a completed expedition
	 */
	@commandRequires(CommandPetExpeditionResolvePacketReq, {
		action: BLOCKABLE_ACTIONS.PET_EXPEDITION_RETURN,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async resolveExpedition(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandPetExpeditionResolvePacketReq,
		context: PacketContext
	): Promise<void> {
		await PetExpeditionCommand.doResolveExpedition(response, player, context);
	}
}

// Register the resolve function to avoid circular dependency
setResolveExpeditionFunction(PetExpeditionCommand.doResolveExpedition);
