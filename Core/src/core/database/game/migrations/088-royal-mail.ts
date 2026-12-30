import {
	DataTypes, QueryInterface
} from "sequelize";
import { MigrationNameChanger } from "../../../../../../Lib/src/database/MigrationNameChanger";

/** Frozen here rather than read from Lib, so the migration keeps its meaning if the first week changes. */
const LETTERS_OF_THE_FIRST_WEEK = 7;

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	// Renumbered after the migrations up to 086 (karma, time gain of an outcome): a database that already ran it under a former name skips it
	if (await MigrationNameChanger.changeMigrationNameFromAny(context, [
		"086-royal-mail.js",
		"079-royal-mail.js",
		"078-royal-mail.js",
		"076-royal-mail.js"
	])) {
		return;
	}

	await context.addColumn("player_missions_info", "royalLettersReceived", {
		type: DataTypes.TINYINT.UNSIGNED,
		allowNull: false,
		defaultValue: 0
	});
	await context.addColumn("player_missions_info", "lastRoyalLetterAt", {
		type: DataTypes.DATE,
		allowNull: true,
		defaultValue: null
	});

	// The royal mail welcomes newcomers only: everyone already in the kingdom has read the whole week.
	await context.sequelize.query(`UPDATE player_missions_info SET royalLettersReceived = ${LETTERS_OF_THE_FIRST_WEEK}`);
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("player_missions_info", "lastRoyalLetterAt");
	await context.removeColumn("player_missions_info", "royalLettersReceived");
}
