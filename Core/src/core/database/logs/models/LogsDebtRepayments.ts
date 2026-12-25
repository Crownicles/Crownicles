import {
	DataTypes, Model, Sequelize
} from "sequelize";

/**
 * A repayment of the debt owed at the notary since a death
 */
export class LogsDebtRepayments extends Model {
	declare readonly playerId: number;

	declare readonly amount: number;

	// Debt left once the repayment is made
	declare readonly debt: number;

	declare readonly date: number;
}

export function initModel(sequelize: Sequelize): void {
	LogsDebtRepayments.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		amount: {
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
		tableName: "debt_repayments",
		freezeTableName: true,
		timestamps: false
	}).removeAttribute("id");
}
