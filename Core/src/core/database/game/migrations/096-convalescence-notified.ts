import {
	DataTypes, QueryInterface
} from "sequelize";

const INDEX_NAME = "idx_players_convalescenceNotified";

/*
 * A dead player who rests long enough is told once that /respawn gives back their whole health. The flag is false from
 * a death until that message: true for everyone at deploy, so that the long dead players are not told. The index keeps
 * the loop looking for the few players resting
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("players", "convalescenceNotified", {
		type: DataTypes.BOOLEAN,
		allowNull: false,
		defaultValue: true
	});
	await context.addIndex("players", ["convalescenceNotified"], { name: INDEX_NAME });
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeIndex("players", INDEX_NAME);
	await context.removeColumn("players", "convalescenceNotified");
}
