import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { datesAreOnSameDay } from "../../../../../../Lib/src/utils/TimeUtils";
import { NumberChangeReason } from "../../../../../../Lib/src/constants/LogsConstants";
import { crowniclesInstance } from "../../../../app";
import { Campaign } from "../../../missions/Campaign";

// skipcq: JS-C1003 - moment does not expose itself as an ES Module.
import moment from "moment";
import { MissionsController } from "../../../missions/MissionsController";
import { Players } from "./Player";
import { CrowniclesPacket } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	LockKey, withLockedEntities
} from "../../../../../../Lib/src/locks/withLockedEntities";

export class PlayerMissionsInfo extends Model {
	/**
	 * Build a {@link LockKey} for this PlayerMissionsInfo row so it
	 * can participate in a `withLockedEntities([...])` composite
	 * critical section. The primary key is `playerId`.
	 */
	static lockKey(playerId: number): LockKey<PlayerMissionsInfo> {
		return {
			model: PlayerMissionsInfo, id: playerId
		};
	}

	/**
	 * Convenience helper for locking a single PlayerMissionsInfo row.
	 * See {@link withLockedEntities} for full semantics.
	 */
	static withLocked<R>(playerId: number, fn: (info: PlayerMissionsInfo) => Promise<R>): Promise<R> {
		return withLockedEntities([PlayerMissionsInfo.lockKey(playerId)], ([info]) => fn(info));
	}

	declare readonly playerId: number;

	declare gems: number;

	declare hasBoughtPointsThisWeek: boolean;

	declare missionSkipsUsedThisWeek: number;

	declare dailyMissionNumberDone: number;

	declare lastDailyMissionCompleted: Date;

	declare dailyMissionBlob: Buffer | null;

	declare campaignProgression: number;

	declare campaignBlob: string;

	/** Letters of the king already delivered during the newcomer's first week. */
	declare royalLettersReceived: number;

	/** When the last letter came, or when the royal mail started counting for this player. */
	declare lastRoyalLetterAt: Date | null;

	/** Number of the last letter whose arrival was notified to the player, so that a letter is announced once. */
	declare royalLettersNotified: number;

	/** Bitmask of what the app has already shown this character, see `APP_STATE_FLAGS`. */
	declare appSeen: number;

	/** JSON list of the rewards told to the app and not seen there yet. */
	declare pendingReveals: string | null;

	declare updatedAt: Date;

	declare createdAt: Date;

	static async resetShopBuyout(): Promise<void> {
		await PlayerMissionsInfo.update({
			hasBoughtPointsThisWeek: false,
			missionSkipsUsedThisWeek: 0
		}, { where: {} });
	}

	public hasCompletedDailyMission(): boolean {
		return this.lastDailyMissionCompleted && datesAreOnSameDay(this.lastDailyMissionCompleted, new Date());
	}

	/**
	 * The column is nullable in database and only defaulted in memory by
	 * {@link PlayerMissionsInfos.getOfPlayer}, so a freshly locked row can still hold NULL.
	 */
	public getCampaignBlob(): string {
		return this.campaignBlob || Campaign.getDefaultCampaignBlob();
	}

	/**
	 * Applied on the balance in database rather than on this instance: a nested critical section of the same
	 * transaction (e.g. a king's challenge tier reached by the points of a completed mission) may have credited
	 * gems through another instance, which saving `this.gems + amount` would silently overwrite.
	 */
	public async addGems(amount: number, keycloakId: string, reason: NumberChangeReason): Promise<void> {
		await this.increment({ gems: amount });
		const { gems } = await PlayerMissionsInfo.findByPk(this.playerId, {
			attributes: ["gems"],
			rejectOnEmpty: true
		});

		// Raw: the instance mirrors the database, it has no pending change on this field
		this.set("gems", gems, { raw: true });

		// Still persists the other pending changes of the instance, which callers rely on
		await this.save();
		crowniclesInstance?.logsDatabase.logGemsChange(keycloakId, this.gems, reason)
			.then();
	}

	public async spendGems(amount: number, response: CrowniclesPacket[], reason: NumberChangeReason): Promise<void> {
		const player = await Players.getById(this.playerId);
		await this.addGems(-amount, player.keycloakId, reason);
		await MissionsController.update(player, response, { missionId: "spendGems" });
	}
}

/**
 * This class is used to treat the missions of a player
 */
export abstract class PlayerMissionsInfos {
	/**
	 * Get the missions of a player
	 * @param playerId
	 */
	public static async getOfPlayer(playerId: number): Promise<PlayerMissionsInfo> {
		const missionsInfo = await PlayerMissionsInfos.ensurePlayerMissionsInfo(playerId);
		if (!missionsInfo.campaignBlob) {
			missionsInfo.campaignBlob = Campaign.getDefaultCampaignBlob();
		}
		return missionsInfo;
	}

	/**
	 * Ensure the row exists when concurrent callers race before acquiring locks.
	 * MariaDB may report a database error instead of a unique constraint error;
	 * after a failed create, re-read the row created by the winning caller.
	 */
	private static async ensurePlayerMissionsInfo(playerId: number): Promise<PlayerMissionsInfo> {
		const existing = await PlayerMissionsInfo.findOne({ where: { playerId } });
		if (existing) {
			return existing;
		}
		try {
			return await PlayerMissionsInfo.create({ playerId });
		}
		catch (error) {
			const createdConcurrently = await PlayerMissionsInfo.findOne({ where: { playerId } });
			if (createdConcurrently) {
				return createdConcurrently;
			}
			throw error;
		}
	}
}

export function initModel(sequelize: Sequelize): void {
	PlayerMissionsInfo.init({
		playerId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		gems: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		hasBoughtPointsThisWeek: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		missionSkipsUsedThisWeek: {
			type: DataTypes.INTEGER,
			defaultValue: 0,
			allowNull: false
		},
		dailyMissionNumberDone: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		lastDailyMissionCompleted: {
			type: DataTypes.DATE,
			defaultValue: null
		},
		dailyMissionBlob: {
			type: DataTypes.BLOB,
			allowNull: true
		},
		campaignProgression: {
			type: DataTypes.INTEGER,
			defaultValue: 1
		},
		campaignBlob: {
			type: DataTypes.STRING
		},
		royalLettersReceived: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		lastRoyalLetterAt: {
			type: DataTypes.DATE,
			defaultValue: null
		},
		royalLettersNotified: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		appSeen: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false,
			defaultValue: 0
		},
		pendingReveals: {
			type: DataTypes.TEXT,
			allowNull: true,
			defaultValue: null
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
		tableName: "player_missions_info",
		freezeTableName: true
	});

	PlayerMissionsInfo.beforeSave(instance => {
		instance.updatedAt = moment()
			.toDate();
	});
}

export default PlayerMissionsInfo;
