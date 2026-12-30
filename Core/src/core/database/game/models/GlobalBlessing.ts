import {
	DataTypes, Model, Sequelize
} from "sequelize";
import {
	BlessingConstants, BlessingType
} from "../../../../../../Lib/src/constants/BlessingConstants";
import {
	Locked, LockKey, withLockedEntities
} from "../../../../../../Lib/src/locks/withLockedEntities";

/** The blessing pool is common to the whole server: the table holds a single row */
const BLESSING_ID = 1;

export class GlobalBlessing extends Model {
	/**
	 * Build a {@link LockKey} for the only row, to lock it along with the ones of a player feeding the pool
	 */
	static lockKey(): LockKey<GlobalBlessing> {
		return {
			model: GlobalBlessing, id: BLESSING_ID
		};
	}

	/**
	 * Convenience helper for locking the pool alone.
	 * See {@link withLockedEntities} for full semantics.
	 */
	static withLocked<R>(fn: (blessing: Locked<GlobalBlessing>) => Promise<R>): Promise<R> {
		return withLockedEntities([GlobalBlessing.lockKey()], ([blessing]) => fn(blessing));
	}

	declare id: number;

	declare poolAmount: number;

	declare poolThreshold: number;

	declare poolStartedAt: Date;

	declare activeBlessingType: number;

	declare blessingEndAt: Date | null;

	declare lastTriggeredByKeycloakId: string | null;

	declare lastBlessingTriggeredAt: Date | null;

	declare updatedAt: Date;

	declare createdAt: Date;
}

export abstract class GlobalBlessings {
	/**
	 * Get the singleton blessing row (always id=1)
	 */
	static async get(): Promise<GlobalBlessing> {
		const [blessing] = await GlobalBlessing.findOrCreate({
			where: { id: BLESSING_ID },
			defaults: {
				id: BLESSING_ID,
				poolAmount: 0,
				poolThreshold: BlessingConstants.INITIAL_POOL_THRESHOLD,
				poolStartedAt: new Date(),
				activeBlessingType: BlessingType.NONE,
				blessingEndAt: null,
				lastTriggeredByKeycloakId: null,
				lastBlessingTriggeredAt: null
			}
		});
		return blessing;
	}
}

export function initModel(sequelize: Sequelize): void {
	GlobalBlessing.init({
		id: {
			type: DataTypes.INTEGER, primaryKey: true, defaultValue: BLESSING_ID
		},
		poolAmount: {
			type: DataTypes.INTEGER, defaultValue: 0, allowNull: false
		},
		poolThreshold: {
			type: DataTypes.INTEGER, defaultValue: BlessingConstants.INITIAL_POOL_THRESHOLD, allowNull: false
		},
		poolStartedAt: {
			type: DataTypes.DATE, allowNull: false
		},
		activeBlessingType: {
			type: DataTypes.INTEGER, defaultValue: BlessingType.NONE, allowNull: false
		},
		blessingEndAt: {
			type: DataTypes.DATE, allowNull: true
		},
		lastTriggeredByKeycloakId: {
			type: DataTypes.STRING, allowNull: true
		},
		lastBlessingTriggeredAt: {
			type: DataTypes.DATE, allowNull: true
		},
		updatedAt: { type: DataTypes.DATE },
		createdAt: { type: DataTypes.DATE }
	}, {
		sequelize, tableName: "global_blessings", freezeTableName: true
	});
}

export default GlobalBlessing;
