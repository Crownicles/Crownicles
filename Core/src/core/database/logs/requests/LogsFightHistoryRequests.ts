import { LogsFightsResults } from "../models/LogsFightsResults";
import {
	HasOne, Op
} from "sequelize";
import { LogsPlayers } from "../models/LogsPlayers";
import { LogsDatabase } from "../LogsDatabase";
import { LogsPlayersGloryPoints } from "../models/LogsPlayersGloryPoints";
import { LeagueDataController } from "../../../../data/League";
import {
	FightHistoryItem, KingGuardFightHistoryItem, PlayerFightHistoryItem
} from "../../../../../../Lib/src/packets/commands/CommandFightHistoryPacket";
import {
	asSeconds, getDateLogs, secondsToMilliseconds, weeksToSeconds
} from "../../../../../../Lib/src/utils/TimeUtils";
import { EloGameResult } from "../../../../../../Lib/src/types/EloGameResult";
import { Week } from "../../../../../../Lib/src/types/TimeTypes";
import {
	KING_GUARD_FIGHT_WINNER, KingGuardFightWinner, LogsKingGuardFightsResults
} from "../models/LogsKingGuardFightsResults";
import { LogsKingGuardFightsRequests } from "./LogsKingGuardFightsRequests";
import { LogsAlterations } from "../models/LogsAlterations";
import {
	buildFightAffections, readLoggedFighterAffection
} from "../LogsFightAffections";

/**
 * The alterations by their id in the alterations table
 */
type AlterationNames = ReadonlyMap<number, string>;

const KING_GUARD_FIGHT_RESULTS: Record<KingGuardFightWinner, EloGameResult> = {
	[KING_GUARD_FIGHT_WINNER.DRAW]: EloGameResult.DRAW,
	[KING_GUARD_FIGHT_WINNER.PLAYER]: EloGameResult.WIN,
	[KING_GUARD_FIGHT_WINNER.GUARD]: EloGameResult.LOSS
};

type HistoryCombinedLogsFightsResults = LogsFightsResults & {
	LogsPlayer1: {
		keycloakId: string;
	};
	LogsPlayer2: {
		keycloakId: string;
	};
};

export abstract class LogsFightHistoryRequests {
	/**
	 * Get the fight history of a player
	 * @param keycloakId
	 * @param count - Number of fights to get
	 */
	static async getFightHistory(keycloakId: string, count: number): Promise<FightHistoryItem[]> {
		const logPlayer = (await LogsDatabase.findOrCreatePlayer(keycloakId))!;
		const [lastFights, kingGuardFights] = await Promise.all([
			LogsFightHistoryRequests.getLastFightsOfPlayer(logPlayer.id, count),
			LogsKingGuardFightsRequests.getLastFightsOfPlayer(logPlayer.id, count)
		]);
		const alterationNames = await LogsFightHistoryRequests.getAlterationNames([
			...lastFights.flatMap(fight => [fight.fightInitiatorAffectionId, fight.player2AffectionId]),
			...kingGuardFights.map(fight => fight.affectionId)
		]);
		const playerFights = await LogsFightHistoryRequests.getPlayerFightHistory(logPlayer, lastFights, alterationNames);

		// King guard fights are logged apart from the ranked fights, so both histories are merged by date
		return [
			...playerFights,
			...kingGuardFights.map(fight => LogsFightHistoryRequests.buildKingGuardFightHistoryItem(fight, alterationNames))
		]
			.sort((a, b) => b.date - a.date)
			.slice(0, count);
	}

	/**
	 * Get the alterations of the given ids of the alterations table, to read the affections logged with the fights
	 * @param ids - Null for a fighter without affection
	 */
	private static async getAlterationNames(ids: (number | null)[]): Promise<AlterationNames> {
		const loggedIds = [...new Set(ids.filter((id): id is number => id !== null))];
		if (loggedIds.length === 0) {
			return new Map();
		}
		const alterations = await LogsAlterations.findAll({
			where: { id: { [Op.in]: loggedIds } }
		});
		return new Map(alterations.map(alteration => [alteration.id, alteration.alteration]));
	}

	/**
	 * What the affections of the fighters of a fight against another player did, from the point of view of the player
	 * @param fight
	 * @param isInitiator - Whether the player started the fight
	 * @param alterationNames
	 */
	private static getPlayerFightAffections(fight: LogsFightsResults, isInitiator: boolean, alterationNames: AlterationNames): Pick<FightHistoryItem, "affections"> {
		const initiatorAffection = readLoggedFighterAffection(alterationNames, {
			affectionId: fight.fightInitiatorAffectionId,
			startingState: fight.fightInitiatorStartingState,
			affectionSoftened: fight.fightInitiatorAffectionSoftened
		});
		const player2Affection = readLoggedFighterAffection(alterationNames, {
			affectionId: fight.player2AffectionId,
			startingState: fight.player2StartingState,
			affectionSoftened: fight.player2AffectionSoftened
		});
		const affections = isInitiator ? buildFightAffections(initiatorAffection, player2Affection) : buildFightAffections(player2Affection, initiatorAffection);
		return affections ? { affections } : {};
	}

	/**
	 * Get the history of the fights of a player against other players
	 * @param logPlayer
	 * @param lastFights - The last fights of the player against other players
	 * @param alterationNames
	 */
	private static async getPlayerFightHistory(logPlayer: LogsPlayers, lastFights: HistoryCombinedLogsFightsResults[], alterationNames: AlterationNames): Promise<PlayerFightHistoryItem[]> {
		const fightsIds = lastFights.map(fight => fight.id);

		// Get the glory points changes of the fights
		const logsFightsGloryPoints = await LogsPlayersGloryPoints.findAll({
			where: {
				fightId: { [Op.in]: fightsIds }
			}
		});

		// Build the fight history items
		return lastFights.map(fight => ({
			...this.buildFightHistoryItem(logsFightsGloryPoints, fight, logPlayer),
			...LogsFightHistoryRequests.getPlayerFightAffections(fight, fight.fightInitiatorId === logPlayer.id, alterationNames)
		}));
	}

	/**
	 * Build a fight history item from a king guard fight, with what the affection of the player did: a king guard has none
	 * @param fight
	 * @param alterationNames
	 */
	private static buildKingGuardFightHistoryItem(fight: LogsKingGuardFightsResults, alterationNames: AlterationNames): KingGuardFightHistoryItem {
		const affections = buildFightAffections(readLoggedFighterAffection(alterationNames, {
			affectionId: fight.affectionId,
			startingState: fight.startingState,
			affectionSoftened: fight.affectionSoftened
		}));
		return {
			id: fight.id,
			...affections ? { affections } : {},
			date: secondsToMilliseconds(asSeconds(fight.date)),
			result: KING_GUARD_FIGHT_RESULTS[fight.winner],
			classes: {
				me: fight.classId,
				opponent: fight.guardClassId
			},
			kingGuard: {
				level: fight.guardLevel,
				...fight.guardId ? { id: fight.guardId } : {}
			}
		};
	}

	/**
	 * Build a fight history item from the logs fights glory points and the fight
	 * @param logsFightsGloryPoints
	 * @param fight
	 * @param logPlayer
	 */
	private static buildFightHistoryItem(logsFightsGloryPoints: LogsPlayersGloryPoints[], fight: HistoryCombinedLogsFightsResults, logPlayer: LogsPlayers): PlayerFightHistoryItem {
		const logsGloryPoints = logsFightsGloryPoints.filter(logsGloryPoint => logsGloryPoint.fightId === fight.id);

		// Something is wrong if we don't have 2 glory points changes
		if (logsGloryPoints.length !== 2) {
			throw new Error(`Fight ${fight.id} doesn't have 2 glory points changes`);
		}

		// Glory points logs
		const fightInitiatorGloryPointsLog = logsGloryPoints.find(logsGloryPoint => logsGloryPoint.playerId === fight.fightInitiatorId)!;
		const player2GloryPointsLog = logsGloryPoints.find(logsGloryPoint => logsGloryPoint.playerId === fight.player2Id)!;

		// Initial glory
		const fightInitiatorInitialGlory = fight.fightInitiatorInitialDefenseGlory! + fight.fightInitiatorInitialAttackGlory!;
		const player2InitialGlory = fight.player2InitialDefenseGlory! + fight.player2InitialAttackGlory!;

		// Glory changes
		const fightInitiatorGloryChange = fightInitiatorGloryPointsLog.isDefense
			? fightInitiatorGloryPointsLog.value - fight.fightInitiatorInitialDefenseGlory!
			: fightInitiatorGloryPointsLog.value - fight.fightInitiatorInitialAttackGlory!;
		const player2GloryChange = player2GloryPointsLog.isDefense
			? player2GloryPointsLog.value - fight.player2InitialDefenseGlory!
			: player2GloryPointsLog.value - fight.player2InitialAttackGlory!;

		// Is initiator
		const isInitiator = fight.fightInitiatorId === logPlayer.id;

		// Leagues changes
		const fightInitiatorOldLeague = LeagueDataController.instance.getByGlory(fightInitiatorInitialGlory);
		const player2OldLeague = LeagueDataController.instance.getByGlory(player2InitialGlory);
		const fightInitiatorNewLeague = LeagueDataController.instance.getByGlory(fightInitiatorInitialGlory + fightInitiatorGloryChange);
		const player2NewLeague = LeagueDataController.instance.getByGlory(player2InitialGlory + player2GloryChange);

		// Build the fight history item
		return {
			id: fight.id,
			initiator: isInitiator,
			opponentKeycloakId: isInitiator ? fight.LogsPlayer2.keycloakId : fight.LogsPlayer1.keycloakId,
			date: secondsToMilliseconds(asSeconds(fight.date)),
			result: fight.winner === 0
				? EloGameResult.DRAW
				: (fight.winner === 1 && isInitiator) || (fight.winner === 2 && fight.player2Id === logPlayer.id)
					? EloGameResult.WIN
					: EloGameResult.LOSS,
			glory: {
				initial: {
					me: isInitiator ? fightInitiatorInitialGlory : player2InitialGlory,
					opponent: isInitiator ? player2InitialGlory : fightInitiatorInitialGlory
				},
				change: {
					me: isInitiator ? fightInitiatorGloryChange : player2GloryChange,
					opponent: isInitiator ? player2GloryChange : fightInitiatorGloryChange
				},
				leaguesChanges: {
					me: fightInitiatorOldLeague !== fightInitiatorNewLeague
						? {
							oldLeague: fightInitiatorOldLeague.id,
							newLeague: fightInitiatorNewLeague.id
						}
						: undefined,
					opponent: player2OldLeague !== player2NewLeague
						? {
							oldLeague: player2OldLeague.id,
							newLeague: player2NewLeague.id
						}
						: undefined
				}
			},
			classes: {
				me: isInitiator ? fight.fightInitiatorClassId! : fight.player2ClassId!,
				opponent: isInitiator ? fight.player2ClassId! : fight.fightInitiatorClassId!
			}
		};
	}

	/**
	 * Get the last fights of a player
	 * @param logPlayerId - The id of the player in the logs database
	 * @param count - The number of fights to get
	 */
	private static async getLastFightsOfPlayer(logPlayerId: number, count: number): Promise<HistoryCombinedLogsFightsResults[]> {
		return await LogsFightsResults.findAll({
			where: {
				[Op.or]: [
					{ fightInitiatorId: logPlayerId },
					{ player2Id: logPlayerId }
				],

				// Friendly fights change no glory, so they cannot be displayed with the glory changes of the history
				friendly: false,
				[Op.not]: { // Only new fights have the property set
					fightInitiatorInitialDefenseGlory: null
				}
			},
			order: [["date", "DESC"]],
			include: [
				{
					model: LogsPlayers,
					association: new HasOne(LogsFightsResults, LogsPlayers, {
						sourceKey: "fightInitiatorId",
						foreignKey: "id",
						as: "LogsPlayer1"
					})
				}, {
					model: LogsPlayers,
					association: new HasOne(LogsFightsResults, LogsPlayers, {
						sourceKey: "player2Id",
						foreignKey: "id",
						as: "LogsPlayer2"
					})
				}
			],
			limit: count
		}) as unknown as HistoryCombinedLogsFightsResults[];
	}

	/**
	 * Count the ranked fights of a player on one side of the fight in the last N weeks
	 * @param keycloakId
	 * @param weeks
	 * @param playerColumn - Column holding the player: the initiator for their attacks, the opponent for their defenses
	 */
	private static async getRankedFightCountInLastNWeeks(keycloakId: string, weeks: Week, playerColumn: "fightInitiatorId" | "player2Id"): Promise<number> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return 0;
		}
		const since = getDateLogs() - weeksToSeconds(weeks);
		return await LogsFightsResults.count({
			where: {
				[playerColumn]: logPlayer.id,
				friendly: false,
				date: { [Op.gte]: since }
			}
		});
	}

	/**
	 * Count the number of ranked fights a player has initiated in the last N weeks
	 * @param keycloakId
	 * @param weeks
	 */
	static getAttackCountInLastNWeeks(keycloakId: string, weeks: Week): Promise<number> {
		return LogsFightHistoryRequests.getRankedFightCountInLastNWeeks(keycloakId, weeks, "fightInitiatorId");
	}

	/**
	 * Count the number of ranked fights a player has undergone as a defender in the last N weeks
	 * @param keycloakId
	 * @param weeks
	 */
	static getDefenseCountInLastNWeeks(keycloakId: string, weeks: Week): Promise<number> {
		return LogsFightHistoryRequests.getRankedFightCountInLastNWeeks(keycloakId, weeks, "player2Id");
	}
}
