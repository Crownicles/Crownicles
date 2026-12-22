import {
	DataTypes,
	Model,
	Sequelize
} from "sequelize";

/**
 * Teleportations logged with game map link ids that cannot be converted to logs ids anymore
 */
export class LogsPlayersTeleportationsLegacy extends Model {
	declare readonly playerId: number;

	declare readonly originMapLinkId: number;

	declare readonly newMapLinkId: number;

	declare readonly date: number;
}

export function initModel(sequelize: Sequelize): void {
	LogsPlayersTeleportationsLegacy.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		originMapLinkId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		newMapLinkId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		date: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		}
	}, {
		sequelize,
		tableName: "players_teleportations_legacy",
		freezeTableName: true,
		timestamps: false
	});

	LogsPlayersTeleportationsLegacy.removeAttribute("id");
}
