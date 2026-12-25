import {
	DataTypes, QueryInterface
} from "sequelize";

const INDEX_NAME = "idx_player_missions_info_royalLettersReceived";

/*
 * A notification tells the newcomer that the next letter of the king waits for their report.
 * Players who read the whole week are the vast majority: the index keeps the loop looking for due letters
 * on the few newcomers still in their first week.
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("player_missions_info", "royalLettersNotified", {
		type: DataTypes.TINYINT.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.addIndex("player_missions_info", ["royalLettersReceived"], { name: INDEX_NAME });
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeIndex("player_missions_info", INDEX_NAME);
	await context.removeColumn("player_missions_info", "royalLettersNotified");
}
