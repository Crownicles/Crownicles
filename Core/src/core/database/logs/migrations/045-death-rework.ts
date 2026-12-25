import {
	DataTypes, QueryInterface
} from "sequelize";

const respawnAttributes = {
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
};

const debtRepaymentAttributes = {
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
};

/**
 * Death rework (#5189): log each /respawn with its repair bill and the debt it leaves, and each repayment of the debt
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.createTable("respawns", respawnAttributes);
	await context.addIndex("respawns", ["playerId"]);
	await context.createTable("debt_repayments", debtRepaymentAttributes);
	await context.addIndex("debt_repayments", ["playerId"]);
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.dropTable("respawns");
	await context.dropTable("debt_repayments");
}
