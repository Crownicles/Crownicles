import {
	DataTypes, Model, Sequelize
} from "sequelize";

// skipcq: JS-C1003 - moment does not expose itself as an ES Module.
import moment from "moment";

export class PlayerTalismans extends Model {
	declare readonly playerId: number;

	declare hasTalisman: boolean;

	declare hasCloneTalisman: boolean;

	declare hasRemoteHarvestTalisman: boolean;

	declare hasVeilTalisman: boolean;

	// Number of steps of the veil talisman quest completed
	declare veilQuestStep: number;

	// When Brann entrusted the current step of the quest, which only counts what is done from then on. Null before the first one
	declare veilQuestStepDate: Date | null;

	declare updatedAt: Date;

	declare createdAt: Date;
}

/**
 * This class is used to treat the talismans of a player
 */
export class PlayerTalismansManager {
	/**
	 * Get the talismans of a player, created on their first read. Several quests read them together: the creation ignores a row
	 * another read just inserted, where `findOrCreate` fails with ER_CHECKREAD under MariaDB snapshot isolation
	 * @param playerId
	 */
	public static async getOfPlayer(playerId: number): Promise<PlayerTalismans> {
		const talismans = await PlayerTalismans.findByPk(playerId);
		if (talismans) {
			return talismans;
		}
		await PlayerTalismans.bulkCreate([{ playerId }], { ignoreDuplicates: true });
		return await PlayerTalismans.findByPk(playerId, { rejectOnEmpty: true });
	}
}

export function initModel(sequelize: Sequelize): void {
	PlayerTalismans.init({
		playerId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		hasTalisman: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		hasCloneTalisman: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		hasRemoteHarvestTalisman: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		hasVeilTalisman: {
			type: DataTypes.BOOLEAN,
			defaultValue: false
		},
		veilQuestStep: {
			type: DataTypes.TINYINT.UNSIGNED,
			defaultValue: 0
		},
		veilQuestStepDate: {
			type: DataTypes.DATE,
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
		tableName: "player_talismans",
		freezeTableName: true
	});

	PlayerTalismans.beforeSave(instance => {
		instance.updatedAt = moment()
			.toDate();
	});
}

export default PlayerTalismans;
