import {
	DataTypes, Model, Sequelize
} from "sequelize";

export class LogsPlayersPossibilities extends Model {
	declare readonly playerId: number;

	declare readonly possibilityId: number;

	declare readonly date: number;

	declare readonly introVariant: string | null;
}

export function initModel(sequelize: Sequelize): void {
	LogsPlayersPossibilities.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		possibilityId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		date: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		introVariant: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: true // Only for an outcome that leaves an intro variant
		}
	}, {
		sequelize,
		tableName: "players_possibilities",
		freezeTableName: true,
		timestamps: false
	});

	LogsPlayersPossibilities.removeAttribute("id");
}
