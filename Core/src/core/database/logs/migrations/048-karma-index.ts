import { QueryInterface } from "sequelize";

const INDEX_NAME = "idx_player_date";

/** The karma logs are read by player and date, like the logs of the other resources of the players (see migration 018) */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addIndex("players_karma", ["playerId", "date"], { name: INDEX_NAME });
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeIndex("players_karma", INDEX_NAME);
}
