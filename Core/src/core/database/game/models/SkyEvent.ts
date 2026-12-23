import {
	DataTypes, Model, Op, Sequelize
} from "sequelize";
import {
	SKY_EVENT_TYPES, SkyEventType, SkySource
} from "../../../../../../Lib/src/constants/SkyConstants";
import {
	SkyEventDetails, SkyEventPayloads, SkyEventView
} from "../../../../../../Lib/src/types/SkyEvent";

/**
 * An event of the sky calendar, common to every player. The game only reads this table: it is filled ahead of time by
 * the background task, so that no player action ever waits for an external service
 */
export class SkyEvent extends Model {
	declare readonly id: number;

	declare readonly type: SkyEventType;

	/** Identifies the phenomenon among the events of its type, so that it is only planned once */
	declare readonly externalId: string;

	declare startDate: Date;

	declare endDate: Date;

	/** JSON of the payload of the type */
	declare data: string;

	declare readonly source: SkySource;

	/** When a grazer added its share to the blessing pool */
	declare readonly contributedAt: Date | null;

	declare updatedAt: Date;

	declare createdAt: Date;

	getPayload<Type extends SkyEventType>(): SkyEventPayloads[Type] {
		return JSON.parse(this.data) as SkyEventPayloads[Type];
	}

	toView(): SkyEventView {
		return {
			startDate: this.startDate.getTime(),
			endDate: this.endDate.getTime(),
			details: {
				type: this.type,
				...this.getPayload()
			} as SkyEventDetails
		};
	}

	/**
	 * Whether the event is a potentially hazardous asteroid
	 */
	isHazardous(): boolean {
		if (this.type !== SKY_EVENT_TYPES.RENDEZVOUS && this.type !== SKY_EVENT_TYPES.GRAZER) {
			return false;
		}
		return this.getPayload<typeof SKY_EVENT_TYPES.RENDEZVOUS>().asteroid.hazardous;
	}
}

export type NewSkyEvent<Type extends SkyEventType> = {
	type: Type;
	externalId: string;
	startDate: Date;
	endDate: Date;
	payload: SkyEventPayloads[Type];
	source: SkySource;
};

export class SkyEvents {
	/**
	 * Plan an event, unless the same phenomenon is already planned: an announced event never changes
	 * @returns true if the event was created
	 */
	static async planIfAbsent<Type extends SkyEventType>(event: NewSkyEvent<Type>): Promise<boolean> {
		const [, created] = await SkyEvent.findOrCreate({
			where: {
				type: event.type, externalId: event.externalId
			},
			defaults: {
				startDate: event.startDate,
				endDate: event.endDate,
				data: JSON.stringify(event.payload),
				source: event.source
			}
		});
		return created;
	}

	static getByExternalId(type: SkyEventType, externalId: string): Promise<SkyEvent | null> {
		return SkyEvent.findOne({
			where: {
				type, externalId
			}
		});
	}

	static existsWithExternalIdPrefix(type: SkyEventType, prefix: string): Promise<boolean> {
		return SkyEvent.findOne({
			where: {
				type, externalId: { [Op.like]: `${prefix}%` }
			}
		}).then(event => event !== null);
	}

	/**
	 * Running events of the given types
	 */
	static getActive(types: readonly SkyEventType[], now: Date): Promise<SkyEvent[]> {
		return SkyEvent.findAll({
			where: {
				type: { [Op.in]: [...types] },
				startDate: { [Op.lte]: now },
				endDate: { [Op.gt]: now }
			},
			order: [["startDate", "ASC"], ["id", "ASC"]]
		});
	}

	/**
	 * Running and coming events of the given types, starting before the given date
	 */
	static getBefore(types: readonly SkyEventType[], now: Date, until: Date): Promise<SkyEvent[]> {
		return SkyEvent.findAll({
			where: {
				type: { [Op.in]: [...types] },
				startDate: { [Op.lt]: until },
				endDate: { [Op.gt]: now }
			},
			order: [["startDate", "ASC"], ["id", "ASC"]]
		});
	}

	/**
	 * Events of a type starting after the given date
	 */
	static getSince(type: SkyEventType, since: Date): Promise<SkyEvent[]> {
		return SkyEvent.findAll({
			where: {
				type, startDate: { [Op.gte]: since }
			},
			order: [["startDate", "ASC"]]
		});
	}

	static async getLatestStart(type: SkyEventType): Promise<Date | null> {
		const latest = await SkyEvent.findOne({
			where: { type },
			order: [["startDate", "DESC"]]
		});
		return latest?.startDate ?? null;
	}

	/**
	 * Claim the contribution of a grazer to the blessing pool
	 * @returns true for the single caller allowed to contribute
	 */
	static async claimContribution(id: number, now: Date): Promise<boolean> {
		const [claimed] = await SkyEvent.update({ contributedAt: now }, {
			where: {
				id, contributedAt: null
			}
		});
		return claimed === 1;
	}
}

export function initModel(sequelize: Sequelize): void {
	SkyEvent.init({
		id: {
			type: DataTypes.INTEGER,
			primaryKey: true,
			autoIncrement: true
		},
		type: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false
		},
		externalId: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false
		},
		startDate: {
			type: DataTypes.DATE,
			allowNull: false
		},
		endDate: {
			type: DataTypes.DATE,
			allowNull: false
		},
		data: {
			type: DataTypes.TEXT,
			allowNull: false
		},
		source: {
			type: DataTypes.STRING(16), // eslint-disable-line new-cap
			allowNull: false
		},
		contributedAt: {
			type: DataTypes.DATE,
			allowNull: true
		},
		updatedAt: { type: DataTypes.DATE },
		createdAt: { type: DataTypes.DATE }
	}, {
		sequelize,
		tableName: "sky_events",
		freezeTableName: true
	});
}

export default SkyEvent;
