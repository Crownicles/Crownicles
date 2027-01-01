import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player, { Players } from "../../core/database/game/models/Player";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { ReactionCollectorFight } from "../../../../Lib/src/packets/interaction/ReactionCollectorFight";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CommandFightNotEnoughEnergyPacketRes,
	CommandFightPacketReq,
	CommandFightResumeReq,
	CommandFightResumeRes,
	CommandFightRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandFightPacket";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { InventorySlots } from "../../core/database/game/models/InventorySlot";
import {
	LogsReadRequests,
	RankedFightResult
} from "../../core/database/logs/LogsReadRequests";
import { LogsFightHistoryRequests } from "../../core/database/logs/requests/LogsFightHistoryRequests";
import {
	FightController
} from "../../core/fights/FightController";
import { FightOvertimeBehavior } from "../../core/fights/FightOvertimeBehavior";
import { PlayerFighter } from "../../core/fights/fighter/PlayerFighter";
import {
	ClassDataController, Class
} from "../../data/Class";
import { crowniclesInstance } from "../../app";
import { EloUtils } from "../../core/utils/EloUtils";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { AiPlayerFighter } from "../../core/fights/fighter/AiPlayerFighter";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { FightRewardPacket } from "../../../../Lib/src/packets/fights/FightRewardPacket";
import { LeagueDataController } from "../../data/League";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { minutesToMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { EloGameResult } from "../../../../Lib/src/types/EloGameResult";
import { PacketUtils } from "../../core/utils/PacketUtils";
import { PlayerWasAttackedNotificationPacket } from "../../../../Lib/src/packets/notifications/PlayerWasAttackedNotificationPacket";
import {
	LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { FightsManager } from "../../core/fights/FightsManager";
import { getPlayerStats } from "./FightPlayerStats";
import {
	calculateMoneyReward, calculateScoreReward, FightInitiatorInformation, getGameResultFromFight, handlePostFightPetLove
} from "./FightRewards";
import { startKingGuardFight } from "./KingGuardFightCommand";
import { LogsQuestRequests } from "../../core/database/logs/requests/LogsQuestRequests";
import { notifyQuestStepCompleted } from "../../core/quests/Quests";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { getFightAffectionWarning } from "../../core/alterations/AffectionFight";
import { settleFinishedAlterations } from "../../core/alterations/PlayerAlterations";
import { actsInFight } from "../../../../Lib/src/utils/FightAffectionUtils";

/*
 * Map to store the cooldowns of players who have been defenders in ranked fights
 * It is updated just before starting a fight, so it prevents a single player to defend two players at the same time as
 * Fights are logged at the end of the fight
 */
export const fightsDefenderCooldowns = new Map<string, number>();

/**
 * Update the players' glory and cooldowns after a fight
 * @param attacker
 * @param defender
 * @param attackerGameResult
 * @param defenderGameResult
 * @param response
 * @param fightLogId
 */
export async function updatePlayersEloAndCooldowns(
	attacker: Player,
	defender: Player,
	attackerGameResult: EloGameResult,
	defenderGameResult: EloGameResult,
	response: CrowniclesPacket[],
	fightLogId: number | null
): Promise<void> {
	// Calculate elo
	const [rawAttackCountInWindow, rawDefenseCountInWindow] = await Promise.all([
		LogsFightHistoryRequests.getAttackCountInLastNWeeks(attacker.keycloakId, FightConstants.ELO.INACTIVE_ATTACKER.WINDOW_WEEKS),
		LogsFightHistoryRequests.getDefenseCountInLastNWeeks(defender.keycloakId, FightConstants.ELO.INACTIVE_DEFENDER.WINDOW_WEEKS)
	]);

	// The current fight is already logged at this point, subtract it to count only the previous attacks and defenses
	const currentFightCount = fightLogId !== null ? 1 : 0;
	const player1KFactor = EloUtils.getAttackerKFactor(attacker, Math.max(0, rawAttackCountInWindow - currentFightCount));
	const player2KFactor = EloUtils.getDefenderKFactor(defender, Math.max(0, rawDefenseCountInWindow - currentFightCount));
	const player1NewRating = EloUtils.calculateNewRating(attacker.attackGloryPoints, defender.defenseGloryPoints, attackerGameResult, player1KFactor);
	const player2NewRating = EloUtils.calculateNewRating(defender.defenseGloryPoints, attacker.attackGloryPoints, defenderGameResult, player2KFactor);

	// Change glory and fightCountdown and save
	await attacker.setGloryPoints(player1NewRating, false, NumberChangeReason.FIGHT, response, fightLogId ?? undefined);
	await defender.setGloryPoints(player2NewRating, true, NumberChangeReason.FIGHT, response, fightLogId ?? undefined);

	/*
	 * Lock both players to apply the fightCountdown decrement atomically.
	 * `setGloryPoints` already takes its own per-player lock through
	 * `MissionsController.update`, but the countdown mutation below would
	 * otherwise be a classic read-modify-write race when two fights resolve
	 * for the same player concurrently — last writer wins and one of the
	 * cooldown decrements would be lost.
	 */
	try {
		await withLockedEntities(
			[Player.lockKey(attacker.id), Player.lockKey(defender.id)] as const,
			async ([lockedAttacker, lockedDefender]) => {
				lockedAttacker.fightCountdown = Math.max(0, lockedAttacker.fightCountdown - 1);
				lockedDefender.fightCountdown = Math.max(0, lockedDefender.fightCountdown - 1);
				await Promise.all([
					lockedAttacker.save(),
					lockedDefender.save()
				]);

				// Reflect the post-lock state on the in-memory instances used by the caller for response building
				attacker.fightCountdown = lockedAttacker.fightCountdown;
				defender.fightCountdown = lockedDefender.fightCountdown;
			}
		);
	}
	catch (e) {
		if (e instanceof LockedRowNotFoundError) {
			CrowniclesLogger.warn(
				`updatePlayersEloAndCooldowns: locked row vanished for players ${attacker.id}/${defender.id} — skipping cooldown update`
			);
		}
		else {
			throw e;
		}
	}
}

/**
 * Send notification to defending player that they were attacked, with what their affection did in the fight
 */
function notifyDefenderOfAttack(fight: FightController): void {
	const defendingFighter = fight.getNonFightInitiatorFighter();
	if (defendingFighter instanceof AiPlayerFighter) {
		const defenderAffection = defendingFighter.getAffection();
		PacketUtils.sendNotifications([
			makePacket(PlayerWasAttackedNotificationPacket, {
				keycloakId: defendingFighter.player.keycloakId,
				attackedByPlayerKeycloakId: fight.fightInitiator.player.keycloakId,
				...actsInFight(defenderAffection) ? { defenderAffection } : {}
			})
		]);
	}
}

/**
 * Build player glory info for reward packet
 */
function buildPlayerGloryInfo(player: Player, oldGlory: number): FightRewardPacket["player1"] {
	return {
		keycloakId: player.keycloakId,
		oldGlory,
		newGlory: player.getGloryPoints(),
		oldLeagueId: LeagueDataController.instance.getByGlory(oldGlory).id,
		newLeagueId: player.getLeague().id
	};
}

/**
 * Code that will be executed when a fight ends (except if the fight has a bug)
 * @param fight
 * @param response
 */
async function fightEndCallback(fight: FightController, response: CrowniclesPacket[]): Promise<void> {
	notifyDefenderOfAttack(fight);

	const fightLogId = await crowniclesInstance?.logsDatabase.logFight(fight) ?? null;
	const gameResults = getGameResultFromFight(fight);

	const fightInitiator = fight.fightInitiator;
	const nonFightInitiator = fight.getNonFightInitiatorFighter();

	const initiatorPlayer = fightInitiator instanceof PlayerFighter || fightInitiator instanceof AiPlayerFighter
		? await Players.getById(fightInitiator.player.id)
		: null;
	const opponentPlayer = nonFightInitiator instanceof PlayerFighter || nonFightInitiator instanceof AiPlayerFighter
		? await Players.getById(nonFightInitiator.player.id)
		: null;

	if (!initiatorPlayer || !opponentPlayer) {
		return;
	}

	const playerDailyFightSummary = await LogsReadRequests.getPersonalInitiatedFightDailySummary(
		fight.fightInitiator.player.keycloakId
	);

	const fightInitiatorInfo: FightInitiatorInformation = {
		playerDailyFightSummary,
		initiatorGameResult: gameResults.initiatorResult,
		initiatorPlayer
	};

	const scoreBonus = await calculateScoreReward(fightInitiatorInfo, response);
	const moneyReward = await calculateMoneyReward(fightInitiatorInfo, response);

	// Save glory before changing it
	const player1OldGlory = initiatorPlayer.getGloryPoints();
	const player2OldGlory = opponentPlayer.getGloryPoints();
	await updatePlayersEloAndCooldowns(initiatorPlayer, opponentPlayer, gameResults.initiatorResult, gameResults.defenderResult, response, fightLogId);

	const petLoveChange = gameResults.isDraw ? undefined : await handlePostFightPetLove(fight, response);

	// Determine winner keycloak id
	const winnerKeycloakId = gameResults.isDraw
		? undefined
		: gameResults.initiatorResult === EloGameResult.WIN
			? initiatorPlayer.keycloakId
			: opponentPlayer.keycloakId;

	response.push(makePacket(FightRewardPacket, {
		points: scoreBonus,
		...moneyReward,
		player1: buildPlayerGloryInfo(initiatorPlayer, player1OldGlory),
		player2: buildPlayerGloryInfo(opponentPlayer, player2OldGlory),
		draw: gameResults.isDraw,
		winnerKeycloakId,
		petLoveChange
	}));

	await notifyFirstRankedFightWin(fightLogId, gameResults.initiatorResult, initiatorPlayer, response);
}

/**
 * The first ranked fight a player starts and wins completes a step of the sealed letter quest.
 * The fight is already logged, so the count includes it
 */
async function notifyFirstRankedFightWin(fightLogId: number | null, initiatorResult: EloGameResult, initiatorPlayer: Player, response: CrowniclesPacket[]): Promise<void> {
	if (fightLogId === null || initiatorResult !== EloGameResult.WIN) {
		return;
	}
	if (await LogsQuestRequests.countInitiatedRankedFightWins(initiatorPlayer.keycloakId) === 1) {
		await notifyQuestStepCompleted(response, initiatorPlayer, {
			questId: QUEST_IDS.SEALED_LETTER,
			stepId: "winPvp"
		});
	}
}

/**
 * Check if a BO3 is already finished (three games played or two wins)
 * @param bo3
 */
function bo3isAlreadyFinished(bo3: RankedFightResult): boolean {
	return bo3.won > 1 || bo3.lost > 1 || bo3.draw + bo3.won + bo3.lost >= 3;
}

/**
 * Check if these players have been defenders recently in the cache map
 * @param validOpponents
 */
function checkPlayersInDefenderCacheMap(validOpponents: Player[]): Player[] {
	const now = Date.now();
	return validOpponents.filter(opponent => {
		const cooldown = fightsDefenderCooldowns.get(opponent.keycloakId);
		if (cooldown) {
			return cooldown < now;
		}
		return true;
	});
}

/**
 * Get the initial valid opponents based on the offset and player
 * @param offset
 * @param player
 */
async function getInitialValidOpponents(offset: number, player: Player): Promise<Player[]> {
	let validOpponents: Player[];
	if (offset === 0) {
		// Fetch both active and regular potential opponents
		const activeOpponents = await Players.findActivePotentialOpponents(
			player,
			FightConstants.ACTIVE_PLAYER_PER_OPPONENT_SEARCH,
			offset
		);
		const regularOpponents = await Players.findPotentialOpponents(
			player,
			FightConstants.PLAYER_PER_OPPONENT_SEARCH,
			offset
		);

		// Combine and remove duplicates based on keycloakId
		validOpponents = [...activeOpponents];
		for (const opp of regularOpponents) {
			if (!validOpponents.some(p => p.keycloakId === opp.keycloakId)) {
				validOpponents.push(opp);
			}
		}
		return validOpponents;
	}
	return await Players.findPotentialOpponents(
		player,
		FightConstants.PLAYER_PER_OPPONENT_SEARCH,
		offset - 1
	);
}

/**
 * Find another player to fight the player that started the command
 * @param player - player that wants to fight
 * @returns player opponent
 */
async function findOpponent(player: Player): Promise<Player | null> {
	for (let offset = 0; offset <= FightConstants.MAX_OFFSET_FOR_OPPONENT_SEARCH; offset++) {
		// Retrieve some potential opponents
		let validOpponents = await getInitialValidOpponents(offset, player);

		if (validOpponents.length === 0) {
			continue;
		}

		// Shuffle the array of opponents to randomize who gets picked first
		validOpponents.sort(() => Math.random() - 0.5);

		// Check if these players have been defenders recently in the cache map
		validOpponents = checkPlayersInDefenderCacheMap(validOpponents);

		// Check if these players have been defenders recently in the database
		const haveBeenDefenderRecently = await LogsReadRequests.hasBeenADefenderInRankedFightSinceMinutes(
			validOpponents.map(opponent => opponent.keycloakId),
			FightConstants.DEFENDER_COOLDOWN_MINUTES
		);

		// Filter out opponents who have been defenders too recently
		const opponentsNotOnCooldown = validOpponents.filter(
			opponent => !haveBeenDefenderRecently[opponent.keycloakId]
		);

		// If nobody is off cooldown in this batch, continue to the next offset
		if (opponentsNotOnCooldown.length === 0) {
			continue;
		}

		// Get IDs for the remaining opponents
		const remainingOpponentKeycloakIds = opponentsNotOnCooldown.map(
			opponent => opponent.keycloakId
		);

		// Fetch the fight results against all remaining valid opponents
		const bo3Map = await LogsReadRequests.getRankedFightsThisWeek(
			player.keycloakId,
			remainingOpponentKeycloakIds
		);

		// Check each remaining opponent to see if the best-of-three is finished
		for (const opponent of opponentsNotOnCooldown) {
			const results = bo3Map.get(opponent.keycloakId) ?? {
				won: 0, lost: 0, draw: 0
			};
			if (!bo3isAlreadyFinished(results)) {
				return opponent;
			}
		}
	}
	return null;
}

/**
 * Start a ranked fight between the attacker and a real opponent controlled by the AI
 * @param attacker
 * @param opponent
 * @param context
 * @param response
 */
async function startRankedFight(attacker: {
	player: Player; playerClass: Class;
}, opponent: Player, context: PacketContext, response: CrowniclesPacket[]): Promise<void> {
	const opponentClass = ClassDataController.instance.getById(opponent.class);
	if (!opponentClass) {
		throw new Error("Class not found for opponent");
	}
	const askingFighter = new PlayerFighter(attacker.player, attacker.playerClass);
	askingFighter.setFightRole(FightConstants.FIGHT_ROLES.ATTACKER);
	await askingFighter.loadStats();
	const incomingFighter = new AiPlayerFighter(opponent, opponentClass);
	incomingFighter.setFightRole(FightConstants.FIGHT_ROLES.DEFENDER);
	await incomingFighter.loadStats();

	const fightController = new FightController(
		{
			fighter1: askingFighter, fighter2: incomingFighter
		},
		{
			overtimeBehavior: FightOvertimeBehavior.END_FIGHT_DRAW,
			context
		}
	);
	fightController.setEndCallback(fightEndCallback);
	fightsDefenderCooldowns.set(opponent.keycloakId, Date.now() + minutesToMilliseconds(FightConstants.DEFENDER_COOLDOWN_MINUTES));
	await fightController.startFight(response);
}

/**
 * Start a ranked fight against a real opponent, or against a king guard when nobody is available
 */
async function startAcceptedFight(player: Player, context: PacketContext, response: CrowniclesPacket[]): Promise<void> {
	const playerClass = ClassDataController.instance.getById(player.class);
	if (!playerClass) {
		throw new Error("Class not found for player");
	}
	const opponent = await findOpponent(player);
	if (opponent) {
		await startRankedFight({
			player, playerClass
		}, opponent, context, response);
	}
	else {
		await startKingGuardFight({
			player, playerClass
		}, context, response);
	}
}

/**
 * Build the callback starting the fight once the player confirmed it
 * @param player
 * @param context
 */
function fightValidationEndCallback(player: Player, context: PacketContext): EndCallback {
	return async (collector, response): Promise<void> => {
		const reaction = collector.getFirstReaction();
		if (reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name) {
			await startAcceptedFight(player, context, response);
		}
		else {
			response.push(makePacket(CommandFightRefusePacketRes, {}));
		}
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.FIGHT_CONFIRMATION);
	};
}

export default class FightCommand {
	@commandRequires(CommandFightResumeReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	public resume(response: CrowniclesPacket[], player: Player): void {
		const fight = FightsManager.getActiveFightOf(player.keycloakId);
		fight?.sendCurrentState(response);
		response.push(makePacket(CommandFightResumeRes, { active: Boolean(fight) }));
	}

	@commandRequires(CommandFightPacketReq, {
		action: BLOCKABLE_ACTIONS.RANKED_FIGHT,
		notBlocked: true,
		whereAllowed: [WhereAllowed.CONTINENT],
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: FightConstants.REQUIRED_LEVEL
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandFightPacketReq, context: PacketContext): Promise<void> {
		await settleFinishedAlterations(player, response);
		const playerActiveObjects = await InventorySlots.getMainSlotsItems(player.id);
		if (!player.hasEnoughEnergyToFight(playerActiveObjects)) {
			response.push(makePacket(CommandFightNotEnoughEnergyPacketRes, {}));
			return;
		}

		const collector = new ReactionCollectorFight(
			await getPlayerStats(player),
			getFightAffectionWarning(player, playerActiveObjects.weapon.itemEnchantmentId)
		);

		const collectorPacket = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			fightValidationEndCallback(player, context)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.FIGHT_CONFIRMATION)
			.build();

		response.push(collectorPacket);
	}
}

/**
 * Clear the fights defender cooldowns cache (used for testing purposes)
 * @returns The number of entries cleared
 */
export function clearFightsDefenderCooldowns(): number {
	const size = fightsDefenderCooldowns.size;
	fightsDefenderCooldowns.clear();
	return size;
}
