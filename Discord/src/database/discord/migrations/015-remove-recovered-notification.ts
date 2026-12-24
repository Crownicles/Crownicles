import { QueryInterface } from "sequelize";
import {
	down as removeRecoveredColumns, up as addRecoveredColumns
} from "./013-add-recovered-notification";

/**
 * The recovery after a knock out is told with the end of the alterations (014): its own settings were never read
 */
export async function up(params: { context: QueryInterface }): Promise<void> {
	await removeRecoveredColumns(params);
}

export async function down(params: { context: QueryInterface }): Promise<void> {
	await addRecoveredColumns(params);
}
