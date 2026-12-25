import {
	DataTypes, QueryInterface
} from "sequelize";

/*
 * A death bills the highest repair bill of the equipment worn during the last big events. A single remembered bill fell
 * to the latest one when it expired, instead of the next highest of the window: the bills of the last big events are
 * kept instead, the remembered bill becoming the first of them
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players", "recentRepairBills", {
		type: DataTypes.STRING(64), // eslint-disable-line new-cap
		allowNull: false,
		defaultValue: ""
	});
	await context.sequelize.query("UPDATE players SET recentRepairBills = CAST(repairBillMemory AS CHAR) WHERE repairBillMemory > 0");
	await context.removeColumn("players", "repairBillMemory");
	await context.removeColumn("players", "repairBillMemoryAge");
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players", "repairBillMemory", {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.addColumn("players", "repairBillMemoryAge", {
		type: DataTypes.TINYINT.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.removeColumn("players", "recentRepairBills");
}
