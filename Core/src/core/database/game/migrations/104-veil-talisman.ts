import {
	DataTypes, QueryInterface
} from "sequelize";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("player_talismans", "hasVeilTalisman", {
		type: DataTypes.BOOLEAN,
		allowNull: false,
		defaultValue: false
	});
	await context.addColumn("player_talismans", "veilQuestStep", {
		type: DataTypes.TINYINT.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.addColumn("player_talismans", "veilQuestStepDate", {
		type: DataTypes.DATE,
		allowNull: true,
		defaultValue: null
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("player_talismans", "hasVeilTalisman");
	await context.removeColumn("player_talismans", "veilQuestStep");
	await context.removeColumn("player_talismans", "veilQuestStepDate");
}
