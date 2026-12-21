import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { Second } from "../../../../../../Lib/src/types/TimeTypes";

export class PlayerApothecaryQuota extends Model {
	declare readonly playerId: number;

	declare readonly weekEnd: Second;

	declare readonly bought: number;
}

export function initModel(sequelize: Sequelize): void {
	PlayerApothecaryQuota.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true
		},
		weekEnd: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		bought: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		}
	}, {
		sequelize,
		tableName: "player_apothecary_quotas",
		freezeTableName: true,
		timestamps: false
	});
}

export default PlayerApothecaryQuota;
