import {
	QueryInterface, QueryTypes
} from "sequelize";
import { KingGuardDataController } from "../../../../data/KingGuard";

/**
 * Most guards of the library changed equipment, and their initial rating was estimated again: the ratings of the guards already
 * in the table follow. A guard barely fights once a year, so they would not settle by themselves. Their records are kept
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	const rows = await context.sequelize.query<{ id: number }>("SELECT id FROM king_guards", { type: QueryTypes.SELECT });
	const guards = rows.flatMap(({ id }) => KingGuardDataController.instance.getById(id) ?? []);
	if (guards.length === 0) {
		return;
	}
	const cases = guards.map(guard => `WHEN ${guard.id} THEN ${guard.initialGlory}`).join(" ");
	const ids = guards.map(guard => guard.id).join(", ");
	await context.sequelize.query(`UPDATE king_guards SET glory = CASE id ${cases} END WHERE id IN (${ids})`);
}

export async function down(): Promise<void> {
	// The former ratings were estimated for an equipment the guards no longer have
}
