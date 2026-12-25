import {
	DataTypes, QueryInterface
} from "sequelize";

/**
 * The intro variant an outcome leaves is logged with it: the next time the player gets the event, the game reads it
 * back from their last log of the event, whatever the numbering of the outcomes has become since
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players_possibilities", "introVariant", {
		type: DataTypes.STRING(64), // eslint-disable-line new-cap
		allowNull: true
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("players_possibilities", "introVariant");
}
