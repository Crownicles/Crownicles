import {
	DataTypes, QueryInterface
} from "sequelize";

/**
 * Death rework (#5189): the debt owed at the notary, the alteration of the lethal outcome kept until /respawn, and the
 * highest repair bill of the equipment worn during the last big events (empty until the first big event)
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players", "debt", {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.addColumn("players", "deathEffectId", {
		type: DataTypes.STRING(32), // eslint-disable-line new-cap
		allowNull: true,
		defaultValue: null
	});
	await context.addColumn("players", "deathEffectLostTime", {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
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
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("players", "debt");
	await context.removeColumn("players", "deathEffectId");
	await context.removeColumn("players", "deathEffectLostTime");
	await context.removeColumn("players", "repairBillMemory");
	await context.removeColumn("players", "repairBillMemoryAge");
}
