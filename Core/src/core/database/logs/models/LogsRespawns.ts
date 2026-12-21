import {
	DataTypes, Model, Sequelize
} from "sequelize";

/**
 * A /respawn: the score lost, the repair bill of the equipment and how it was paid, with the money carried or as a debt at the notary
 */
export class LogsRespawns extends Model {
	declare readonly playerId: number;

	declare readonly lostScore: number;

	declare readonly repairBill: number;

	declare readonly paidMoney: number;

	declare readonly debtAdded: number;

	declare readonly debtErased: number;

	// Total debt of the player once the bill is settled
	declare readonly debt: number;

	declare readonly date: number;
}

export function initModel(sequelize: Sequelize): void {
	LogsRespawns.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		lostScore: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		repairBill: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		paidMoney: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		debtAdded: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		debtErased: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		debt: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		date: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		}
	}, {
		sequelize,
		tableName: "respawns",
		freezeTableName: true,
		timestamps: false
	}).removeAttribute("id");
}
