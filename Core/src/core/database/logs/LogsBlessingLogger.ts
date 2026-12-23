import { LogsBlessings } from "./models/LogsBlessings";
import { LogsBlessingsContributions } from "./models/LogsBlessingsContributions";
import { LogsPlayers } from "./models/LogsPlayers";
import { findOrCreateLogsPlayer } from "./LogsPlayerResolver";
import {
	fn, col, Op
} from "sequelize";
import {
	dateToLogs, getDateLogs
} from "../../../../../Lib/src/utils/TimeUtils";
import { BlessingConstants } from "../../../../../Lib/src/constants/BlessingConstants";

/**
 * Parameters for logging a blessing activation
 */
export interface BlessingActivationParams {
	blessingType: number;
	triggeredByKeycloakId: string;
	poolThreshold: number;
	durationHours: number;
}

/**
 * Parameters for logging a blessing contribution
 */
export interface BlessingContributionParams {
	keycloakId: string;
	amount: number;
	newPoolAmount: number;
}

/**
 * Internal structure for creating blessing log entries
 */
interface BlessingLogEntry {
	blessingType: number;
	action: string;
	triggeredByPlayerId: number | null;
	poolThreshold: number;
	durationHours: number | null;
}

/**
 * Handles all blessing-related logging operations.
 * Extracted from LogsDatabase to reduce class size and improve cohesion.
 */
export class LogsBlessingLogger {
	/**
	 * Create a blessing log entry with common fields
	 */
	private async createBlessingLog(entry: BlessingLogEntry): Promise<void> {
		await LogsBlessings.create({
			...entry,
			date: getDateLogs()
		});
	}

	/**
	 * Log a blessing activation
	 */
	async logBlessingActivation(params: BlessingActivationParams): Promise<void> {
		// A grazer filling the pool is no player
		const player = params.triggeredByKeycloakId === BlessingConstants.SKY_TRIGGER
			? null
			: await findOrCreateLogsPlayer(params.triggeredByKeycloakId);
		await this.createBlessingLog({
			blessingType: params.blessingType,
			action: "activate",
			triggeredByPlayerId: player ? player.id : null,
			poolThreshold: params.poolThreshold,
			durationHours: params.durationHours
		});
	}

	/**
	 * Log a blessing expiration (duration over)
	 */
	async logBlessingExpiration(blessingType: number, poolThreshold: number): Promise<void> {
		await this.createBlessingLog({
			blessingType,
			action: "expire",
			triggeredByPlayerId: null,
			poolThreshold,
			durationHours: null
		});
	}

	/**
	 * Log a pool expiration (4-day timeout without filling)
	 */
	async logBlessingPoolExpiration(newThreshold: number): Promise<void> {
		await this.createBlessingLog({
			blessingType: 0,
			action: "pool_expire",
			triggeredByPlayerId: null,
			poolThreshold: newThreshold,
			durationHours: null
		});
	}

	/**
	 * Log a player contribution to the blessing pool
	 */
	async logBlessingContribution(params: BlessingContributionParams): Promise<void> {
		const player = await findOrCreateLogsPlayer(params.keycloakId);
		if (!player) {
			return;
		}
		await LogsBlessingsContributions.create({
			playerId: player.id,
			amount: params.amount,
			newPoolAmount: params.newPoolAmount,
			date: getDateLogs()
		});
	}

	/**
	 * Get the total lifetime contribution amount for a player
	 */
	async getLifetimeContributions(keycloakId: string): Promise<number> {
		const player = await findOrCreateLogsPlayer(keycloakId);
		if (!player) {
			return 0;
		}
		return await LogsBlessingsContributions.sum("amount", {
			where: { playerId: player.id }
		}) ?? 0;
	}

	/**
	 * Get all contributions since a given date, grouped by player keycloakId
	 * Used to rebuild the in-memory contributionsTracker after a restart
	 */
	async getContributionsSince(since: Date): Promise<Map<string, number>> {
		return await this.contributionsByPlayer({ [Op.gte]: dateToLogs(since) });
	}

	/**
	 * Get the contributions of the pool that triggered the blessing activated at the given date:
	 * everything after the previous activation or pool expiry, since no one can contribute while a blessing runs
	 */
	async getContributionsOfCompletedPool(triggeredAt: Date): Promise<Map<string, number>> {
		const previousCycleEnd = await LogsBlessings.max("date", {
			where: {
				action: { [Op.in]: ["activate", "pool_expire"] },
				date: { [Op.lt]: dateToLogs(triggeredAt) }
			}
		}) as number | null;
		return await this.contributionsByPlayer({ [Op.gt]: previousCycleEnd ?? 0 });
	}

	private async contributionsByPlayer(date: { [Op.gte]: number } | { [Op.gt]: number }): Promise<Map<string, number>> {
		const results = await LogsBlessingsContributions.findAll({
			attributes: [
				"playerId",
				[fn("SUM", col("amount")), "totalAmount"]
			],
			where: { date },
			group: ["playerId"],
			raw: true
		}) as unknown as {
			playerId: number;
			totalAmount: number;
		}[];

		const contributionsMap = new Map<string, number>();

		if (results.length === 0) {
			return contributionsMap;
		}

		const playerIds = results.map(row => row.playerId);
		const players = await LogsPlayers.findAll({
			where: {
				id: { [Op.in]: playerIds }
			},
			raw: true
		}) as unknown as {
			id: number;
			keycloakId: string;
		}[];

		const playerIdToKeycloakId = new Map<number, string>();
		for (const player of players) {
			playerIdToKeycloakId.set(player.id, player.keycloakId);
		}

		for (const row of results) {
			const keycloakId = playerIdToKeycloakId.get(row.playerId);
			if (keycloakId) {
				contributionsMap.set(keycloakId, row.totalAmount);
			}
		}

		return contributionsMap;
	}
}
