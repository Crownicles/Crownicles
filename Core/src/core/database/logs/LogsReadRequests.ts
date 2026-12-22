import { LogsDailyPotions } from "./models/LogsDailyPotions";
import { LogsClassicalShopBuyouts } from "./models/LogsClassicalShopBuyouts";
import {
	HasOne, Op
} from "sequelize";
import { ShopItemType } from "../../../../../Lib/src/constants/LogsConstants";
import { LogsDatabase } from "./LogsDatabase";
import { LogsPlayersPossibilities } from "./models/LogsPlayersPossibilities";
import { LogsPossibilities } from "./models/LogsPossibilities";
import { LogsPlayers } from "./models/LogsPlayers";
import { LogsPlayersTravels } from "./models/LogsPlayersTravels";
import { LogsPlayersSmallEvents } from "./models/LogsPlayersSmallEvents";
import { LogsSmallEvents } from "./models/LogsSmallEvents";
import {
	asMinutes,
	asSeconds,
	dateToLogs,
	getNextWeekDayMidnight,
	getTodayMidnight,
	millisecondsToSeconds,
	minutesToMilliseconds,
	msDiff, nowMs,
	secondsToMilliseconds
} from "../../../../../Lib/src/utils/TimeUtils";
import { Second } from "../../../../../Lib/src/types/TimeTypes";
import {
	DayOfTheWeek, TimeConstants
} from "../../../../../Lib/src/constants/TimeConstants";
import { LogsMapLinks } from "./models/LogsMapLinks";
import { MapConstants } from "../../../../../Lib/src/constants/MapConstants";
import { LogsFightsResults } from "./models/LogsFightsResults";
import { LogsSeasonEnd } from "./models/LogsSeasonEnd";
import { LogsPlayerLeagueReward } from "./models/LogsPlayerLeagueReward";
import { LogsPlayersClassChanges } from "./models/LogsPlayersClassChanges";
import Player from "../game/models/Player";
import { PVEConstants } from "../../../../../Lib/src/constants/PVEConstants";
import { LogsGuildsJoins } from "./models/LogsGuildJoins";
import { LogsGuilds } from "./models/LogsGuilds";
import { MapLocationDataController } from "../../../data/MapLocation";
import { LogsExpeditions } from "./models/LogsExpeditions";
import { ExpeditionConstants } from "../../../../../Lib/src/constants/ExpeditionConstants";
import { LogsInnRooms } from "./models/LogsInnRooms";
import { getPveIslandLeaveDates } from "./requests/LogsPveIslandRequests";
import { LogsKingGuardFightsRequests } from "./requests/LogsKingGuardFightsRequests";

export type RankedFightResult = {
	won: number;
	lost: number;
	draw: number;
};

export type PersonalFightDailySummary = {
	won: number;
	draw: number;
	played: number;
};

export type WeeklyShopBuyoutScope = {
	playerId: number;
	startOfWeek: Second;
};


/**
 * This class is used to read some information in the log database in case it is needed for gameplay purposes
 */

export class LogsReadRequests {
	static async getLastTimeThePlayerHasEditedHisClass(playerKeycloakId: string): Promise<Date> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return new Date(0);
		}
		return LogsPlayersClassChanges.findOne({
			where: { playerId: logPlayer.id },
			order: [["date", "DESC"]],
			limit: 1
		})
			.then(res => new Date(res ? res.date * 1000 : 0));
	}

	/**
	 * Get the amount of time a specific player has bought the daily potion since the last time it was reset
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 */
	static async getAmountOfDailyPotionsBoughtByPlayer(playerKeycloakId: string): Promise<number> {
		const dateOfLastDailyPotionReset = await this.getDateOfLastDailyPotionReset();
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return 0;
		}
		return LogsClassicalShopBuyouts.count({
			where: {
				playerId: logPlayer.id,
				shopItem: ShopItemType.DAILY_POTION,
				date: {
					[Op.gte]: dateOfLastDailyPotionReset
				}
			}
		});
	}

	/**
	 * Get the amount of tokens a specific player has bought today
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 */
	static async getAmountOfTokensBoughtByPlayerToday(playerKeycloakId: string): Promise<number> {
		const todayMidnight = dateToLogs(getTodayMidnight());
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return 0;
		}
		return await LogsClassicalShopBuyouts.sum("amount", {
			where: {
				playerId: logPlayer.id,
				shopItem: ShopItemType.TOKEN,
				date: { [Op.gte]: todayMidnight }
			}
		}) ?? 0;
	}

	/**
	 * Resolve the shared scope (log player id + start-of-week timestamp) used by the
	 * weekly shop buyout aggregations. Returns null when no log player could be found or
	 * created for the given keycloak id.
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 */
	private static async resolveWeeklyShopBuyoutScope(playerKeycloakId: string): Promise<WeeklyShopBuyoutScope | null> {
		const startOfWeek = asSeconds(Math.floor(millisecondsToSeconds(msDiff(getNextWeekDayMidnight(DayOfTheWeek.SUNDAY), TimeConstants.MS_TIME.WEEK))));
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return null;
		}
		return {
			playerId: logPlayer.id,
			startOfWeek
		};
	}

	/**
	 * Get the amount of tokens a specific player has bought this week
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 */
	static async getAmountOfTokensBoughtByPlayerThisWeek(playerKeycloakId: string): Promise<number> {
		const scope = await LogsReadRequests.resolveWeeklyShopBuyoutScope(playerKeycloakId);
		if (!scope) {
			return 0;
		}
		return await LogsClassicalShopBuyouts.sum("amount", {
			where: {
				playerId: scope.playerId,
				shopItem: ShopItemType.TOKEN,
				date: { [Op.gt]: scope.startOfWeek }
			}
		}) ?? 0;
	}

	/**
	 * Get the number of shop items of the given kinds a specific player has bought this week
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 * @param shopItems - The kinds of shop items counted
	 */
	static async getAmountOfShopItemsBoughtByPlayerThisWeek(playerKeycloakId: string, shopItems: readonly ShopItemType[]): Promise<number> {
		const scope = await LogsReadRequests.resolveWeeklyShopBuyoutScope(playerKeycloakId);
		if (!scope) {
			return 0;
		}
		return LogsClassicalShopBuyouts.count({
			where: {
				playerId: scope.playerId,
				shopItem: { [Op.in]: [...shopItems] },
				date: { [Op.gt]: scope.startOfWeek }
			}
		});
	}

	/**
	 * Get the number of times a specific player has received the token merchant charity this week
	 * @param playerKeycloakId - The keycloak id of the player we want to check on
	 */
	static getTokenCharityCountReceivedByPlayerThisWeek(playerKeycloakId: string): Promise<number> {
		return LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek(playerKeycloakId, [ShopItemType.TOKEN_CHARITY]);
	}

	/**
	 * Get the members of the player's guild that left the pve island recently enough to still be considered as allies.
	 * Members still on the island have no leave date and are handled by the caller.
	 */
	static async getGuildMembersThatWereOnPveIsland(player: Player): Promise<Player[]> {
		if (!player.guildId) {
			return [];
		}

		// Get all the players in the guild excluding the player
		const playersInGuild = await Player.findAll({
			where: {
				guildId: player.guildId,
				id: { [Op.not]: player.id }
			}
		});

		// Convert the players to log players
		const logsPlayers = await LogsPlayers.findAll({
			where: { keycloakId: { [Op.in]: playersInGuild.map(guildMember => guildMember.keycloakId) } }
		});

		const leaveTravels = await getPveIslandLeaveDates(logsPlayers.map(logsPlayer => logsPlayer.id));
		const oldestAcceptedLeaveDate = dateToLogs(new Date(Date.now() - PVEConstants.TIME_CHECKED_FOR_PLAYERS_THAT_WERE_ON_THE_ISLAND));
		const recentlyLeftLogsPlayerIds = new Set(leaveTravels
			.filter(travel => travel.leaveDate > oldestAcceptedLeaveDate)
			.map(travel => travel.playerId));
		const recentlyLeftKeycloakIds = new Set(logsPlayers
			.filter(logsPlayer => recentlyLeftLogsPlayerIds.has(logsPlayer.id))
			.map(logsPlayer => logsPlayer.keycloakId));

		return playersInGuild.filter(guildMember => recentlyLeftKeycloakIds.has(guildMember.keycloakId));
	}

	/**
	 * Get the date of the last daily potion reset
	 */
	static async getDateOfLastDailyPotionReset(): Promise<number> {
		const result = await LogsDailyPotions.findOne({
			order: [["date", "DESC"]]
		});
		return result?.date ?? 0;
	}

	/**
	 * Get the date of the last season reset
	 */
	static async getDateOfLastSeasonReset(): Promise<number> {
		const result = await LogsSeasonEnd.findOne({
			order: [["date", "DESC"]]
		});
		return result?.date ?? 0;
	}

	/**
	 * Get the date of the last season reset
	 */
	static async getDateOfLastLeagueReward(playerKeycloakId: string): Promise<number | null> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return null;
		}
		return LogsPlayerLeagueReward.findOne({
			order: [["date", "DESC"]],
			where: { playerId: logPlayer.id }
		}).then(result => result?.date ?? null);
	}

	/**
	 * Get the log of the last time the player got the big event
	 * @param keycloakId
	 * @param eventId
	 */
	private static async getLastEventLog(keycloakId: string, eventId: number): Promise<LogsPlayersPossibilities | null> {
		// Skip if keycloakId is invalid (can happen with deleted/corrupted players)
		if (!keycloakId) {
			return null;
		}

		// Get all possibilities id for the big event
		const possibilityIds = (await LogsPossibilities.findAll({
			where: { bigEventId: eventId }
		})).map(possibility => possibility.id);

		// Get logs player id
		const logsPlayer = await LogsPlayers.findOne({
			where: { keycloakId }
		});

		// If player doesn't exist in logs yet, they haven't done this event before
		if (!logsPlayer) {
			return null;
		}

		// Find the last one
		return LogsPlayersPossibilities.findOne({
			order: [["date", "DESC"]],
			where: {
				possibilityId: {
					[Op.in]: possibilityIds
				},
				playerId: logsPlayer.id
			}
		});
	}

	/**
	 * Get the date of the last event id for the player
	 * @param keycloakId
	 * @param eventId
	 */
	static async getLastEventDate(keycloakId: string, eventId: number): Promise<Date | null> {
		const lastEvent = await this.getLastEventLog(keycloakId, eventId);
		return lastEvent ? new Date(lastEvent.date * 1000) : null;
	}

	/**
	 * Get the intro variant left by the outcome the player got the last time they got the big event
	 * @param keycloakId
	 * @param eventId
	 */
	static async getLastEventIntroVariant(keycloakId: string, eventId: number): Promise<string | null> {
		return (await this.getLastEventLog(keycloakId, eventId))?.introVariant ?? null;
	}

	/**
	 * Get the amount of time the player went on the PVE island this week
	 * @param keycloakId
	 * @param guildId
	 */
	static async getCountPVEIslandThisWeek(keycloakId: string, guildId: number | null): Promise<number> {
		if (guildId && await this.joinGuildThisWeekRequest(keycloakId, guildId)) {
			return PVEConstants.TRAVEL_COST.length;
		}

		return await this.travelsOnPveIslandsCountThisWeekRequest(keycloakId);
	}

	/**
	 * Check if the players have been defenders in a ranked fight since the last minute
	 * @param playerKeycloakIds - The array of player Keycloak IDs to check
	 * @param minutes - The number of minutes to check
	 * @returns An object mapping playerKeycloakIds to booleans indicating whether each player has been a defender
	 */
	static async hasBeenADefenderInRankedFightSinceMinutes(
		playerKeycloakIds: string[],
		minutes: number
	): Promise<{ [key: string]: boolean }> {
		interface LogsFightsResultsWithPlayer2 {
			LogsPlayer2: {
				keycloakId: string;
			};
		}

		const results = await LogsFightsResults.findAll({
			attributes: [],
			where: {
				date: {
					[Op.gt]: Math.floor(millisecondsToSeconds(msDiff(nowMs(), minutesToMilliseconds(asMinutes(minutes)))))
				},
				friendly: false
			},
			include: [
				{
					model: LogsPlayers,
					association: new HasOne(LogsFightsResults, LogsPlayers, {
						sourceKey: "player2Id",
						foreignKey: "id",
						as: "LogsPlayer2"
					}),
					attributes: ["keycloakId"],
					required: true, // Ensure only records with LogsPlayer2 are returned
					where: {
						keycloakId: {
							[Op.in]: playerKeycloakIds
						}
					}
				}
			]
		});

		const resultsWithPlayer2 = results as (typeof results[0] & LogsFightsResultsWithPlayer2)[];
		const foundKeycloakIds = new Set(
			resultsWithPlayer2.map(result => result.LogsPlayer2.keycloakId)
		);
		return Object.fromEntries(
			playerKeycloakIds.map(id => [id, foundKeycloakIds.has(id)])
		);
	}

	/**
	 * Get the personal fight daily summary of a player only for the fights he initiated
	 * @param playerKeycloakId
	 */
	static async getPersonalInitiatedFightDailySummary(playerKeycloakId: string): Promise<PersonalFightDailySummary> {
		const startTimestamp = dateToLogs(getTodayMidnight());

		// Find all ranked (non-friendly) fights for today initiated by the player
		const fights = await LogsFightsResults.findAll({
			where: {
				"date": { [Op.gt]: startTimestamp },
				"friendly": false,
				"$LogsPlayer1.keycloakId$": playerKeycloakId
			},
			include: [
				{
					model: LogsPlayers,
					association: new HasOne(LogsFightsResults, LogsPlayers, {
						sourceKey: "fightInitiatorId",
						foreignKey: "id",
						as: "LogsPlayer1"
					}),
					attributes: ["keycloakId"]
				}
			]
		});

		// King guard fights share the daily money cap of ranked fights
		const kingGuardSummary = await LogsKingGuardFightsRequests.getDailySummary(playerKeycloakId);

		return {
			played: fights.length + kingGuardSummary.played,
			won: fights.filter(fight => fight.winner === 1).length + kingGuardSummary.won,
			draw: fights.filter(fight => fight.winner === 0).length + kingGuardSummary.draw
		};
	}


	/**
	 * Get the fights of a player against a specific other player this week
	 * @param attackerKeycloakId - The keycloak id of the attacker
	 * @param defenderKeycloakIds - The keycloak ids of the defenders
	 */
	static async getRankedFightsThisWeek(attackerKeycloakId: string, defenderKeycloakIds: string[]): Promise<Map<string, RankedFightResult>> {
		interface LogsFightsResultsWithPlayer2 {
			LogsPlayer2: {
				keycloakId: string;
			};
		}

		const results = await LogsFightsResults.findAll({
			where: {
				"$LogsPlayer1.keycloakId$": attackerKeycloakId,
				"$LogsPlayer2.keycloakId$": { [Op.in]: defenderKeycloakIds },
				"date": {
					[Op.gt]: Math.floor(millisecondsToSeconds(msDiff(getNextWeekDayMidnight(DayOfTheWeek.SATURDAY), TimeConstants.MS_TIME.WEEK)))
				},
				"friendly": false
			},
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
			]
		});
		const fights = results as (typeof results[0] & LogsFightsResultsWithPlayer2)[];

		// Group fights by defenderKeycloakId
		const fightsByDefender = new Map<string, LogsFightsResults[]>();
		for (const fight of fights) {
			const defenderKeycloakId = fight.LogsPlayer2.keycloakId;
			if (!fightsByDefender.has(defenderKeycloakId)) {
				fightsByDefender.set(defenderKeycloakId, []);
			}
			fightsByDefender.get(defenderKeycloakId)!.push(fight);
		}

		// Calculate the bo3 for each defender
		const resultMap = new Map<string, RankedFightResult>();
		for (const [defenderKeycloakId, defenderFights] of fightsByDefender.entries()) {
			const rankedFightResult = this.parseFightListToRankedFightData(defenderFights);
			resultMap.set(defenderKeycloakId, rankedFightResult);
		}
		return resultMap;
	}


	/**
	 * Get the amount of time a specific player has bought the energy heal since the last season reset
	 * @param playerKeycloakId
	 */
	static async getAmountOfHealEnergyBoughtByPlayerThisWeek(playerKeycloakId: string): Promise<number> {
		const dateOfLastSeasonReset = await this.getDateOfLastSeasonReset();
		const logPlayer = await LogsDatabase.findOrCreatePlayer(playerKeycloakId);
		if (!logPlayer) {
			return 0;
		}
		return LogsClassicalShopBuyouts.count({
			where: {
				playerId: logPlayer.id,
				shopItem: ShopItemType.ENERGY_HEAL,
				date: {
					[Op.gte]: dateOfLastSeasonReset
				}
			}
		});
	}

	/**
	 * Counts how many times a player has traveled to PVE islands this week
	 * @param keycloakId - The keycloak id of the player
	 * @returns Number of PVE island travels this week
	 */
	private static async travelsOnPveIslandsCountThisWeekRequest(keycloakId: string): Promise<number> {
		return await LogsPlayersTravels.count({
			where: {
				"$LogsPlayer.keycloakId$": keycloakId,
				"date": {
					[Op.gt]: Math.floor(millisecondsToSeconds(msDiff(getNextWeekDayMidnight(DayOfTheWeek.SUNDAY), TimeConstants.MS_TIME.WEEK)))
				},
				"$LogsMapLink.start$": MapLocationDataController.instance.getWithAttributes([MapConstants.MAP_ATTRIBUTES.MAIN_CONTINENT])[0].id,
				"$LogsMapLink.end$": {
					[Op.in]: MapLocationDataController.instance.getWithAttributes([MapConstants.MAP_ATTRIBUTES.PVE_ISLAND_ENTRY])
						.map(mapLocation => mapLocation.id)
				}
			},
			include: [
				{
					model: LogsPlayers,
					association: new HasOne(LogsPlayersTravels, LogsPlayers, {
						sourceKey: "playerId", foreignKey: "id"
					})
				}, {
					model: LogsMapLinks,
					association: new HasOne(LogsPlayersTravels, LogsMapLinks, {
						sourceKey: "mapLinkId", foreignKey: "id"
					})
				}
			],
			col: "playerId"
		});
	}

	/**
	 * Checks if a player has joined a specific guild this week
	 * @param keycloakId - The keycloak id of the player
	 * @param guildId - The guild id to check
	 * @returns True if the player joined the guild this week
	 */
	private static async joinGuildThisWeekRequest(keycloakId: string, guildId: number): Promise<boolean> {
		return await LogsGuildsJoins.count({
			where: {
				"$LogsPlayer.keycloakId$": keycloakId,
				"$LogsGuild.gameId$": guildId,
				"date": {
					[Op.gt]: Math.floor(millisecondsToSeconds(msDiff(getNextWeekDayMidnight(DayOfTheWeek.SUNDAY), TimeConstants.MS_TIME.WEEK)))
				}
			},
			include: [
				{
					model: LogsPlayers,
					association: new HasOne(LogsGuildsJoins, LogsPlayers, {
						sourceKey: "addedId", foreignKey: "id"
					})
				}, {
					model: LogsGuilds,
					association: new HasOne(LogsGuildsJoins, LogsGuilds, {
						sourceKey: "guildId", foreignKey: "id"
					})
				}
			],
			col: "addedId"
		}) !== 0;
	}

	/**
	 * Parse the fight results to a ranked fight result which allows knowing how many fights the player won,
	 * lost or draw from the list given in parameter
	 * Warning: this function does not check for a specific player, it just counts the fights
	 * @param fights
	 */
	private static parseFightListToRankedFightData(fights: LogsFightsResults[]): RankedFightResult {
		const ret = {
			won: 0,
			lost: 0,
			draw: 0
		};
		const fightersId = [];
		for (const fight of fights) {
			if (fightersId.length === 0) {
				fightersId.push(fight.fightInitiatorId);
				fightersId.push(fight.player2Id);
			}
			if (fight.winner === 0) {
				ret.draw++;
			}
			else if (fight.winner === 1 && fight.fightInitiatorId === fightersId[0] || fight.winner === 2 && fight.player2Id === fightersId[0]) {
				ret.won++;
			}
			else {
				ret.lost++;
			}
		}
		return ret;
	}

	/**
	 * Get the number of times a player has encountered a specific small event
	 * @param keycloakId - The keycloak id of the player
	 * @param smallEventName - The name of the small event
	 * @param since - Only count the encounters from this date, all of them by default
	 */
	static async getSmallEventEncounterCount(keycloakId: string, smallEventName: string, since?: Date): Promise<number> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return 0;
		}
		const smallEvent = await LogsSmallEvents.findOne({
			where: { name: smallEventName }
		});

		if (!smallEvent) {
			return 0;
		}

		return await LogsPlayersSmallEvents.count({
			where: {
				playerId: logPlayer.id,
				smallEventId: smallEvent.id,
				...since ? { date: { [Op.gte]: dateToLogs(since) } } : {}
			}
		});
	}

	/**
	 * When the player last encountered a specific small event, null if never
	 * @param keycloakId - The keycloak id of the player
	 * @param smallEventName - The name of the small event
	 */
	static async getLastSmallEventDate(keycloakId: string, smallEventName: string): Promise<Date | null> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		const smallEvent = await LogsSmallEvents.findOne({
			where: { name: smallEventName }
		});
		if (!logPlayer || !smallEvent) {
			return null;
		}
		const last = await LogsPlayersSmallEvents.findOne({
			where: {
				playerId: logPlayer.id,
				smallEventId: smallEvent.id
			},
			order: [["date", "DESC"]]
		});
		return last ? new Date(secondsToMilliseconds(asSeconds(last.date))) : null;
	}

	/**
	 * Whether the player rented a room in an inn during the given last seconds
	 * @param keycloakId - The keycloak id of the player
	 * @param duration - How far back to look, in seconds
	 */
	static async hasSleptInInnDuringLast(keycloakId: string, duration: Second): Promise<boolean> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return false;
		}
		return await LogsInnRooms.count({
			where: {
				playerId: logPlayer.id,
				date: {
					[Op.gte]: Math.floor(millisecondsToSeconds(msDiff(nowMs(), secondsToMilliseconds(duration))))
				}
			}
		}) > 0;
	}

	/**
	 * Count the number of successful expeditions for a player
	 * @param keycloakId - The keycloak id of the player
	 */
	static async countSuccessfulExpeditions(keycloakId: string): Promise<number> {
		const logPlayer = await LogsDatabase.findOrCreatePlayer(keycloakId);
		if (!logPlayer) {
			return 0;
		}
		return LogsExpeditions.count({
			where: {
				playerId: logPlayer.id,
				action: ExpeditionConstants.LOG_ACTION.COMPLETE,
				success: true
			}
		});
	}
}
