import {
	DataTypes, QueryInterface
} from "sequelize";

/*
 * When the hungry character last ate the ration meant for their pet (#5194): only the first ration of a hunger is eaten,
 * the next ones go to the pet
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players", "rationEatenAt", {
		type: DataTypes.DATE,
		allowNull: true,
		defaultValue: null
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("players", "rationEatenAt");
}
