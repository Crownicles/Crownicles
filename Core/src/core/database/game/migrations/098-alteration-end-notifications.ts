import { QueryInterface } from "sequelize";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.sequelize.query(`
		ALTER TABLE players
			ADD activityEndPending BOOLEAN NOT NULL DEFAULT FALSE,
			ADD affectionEndPending BOOLEAN NOT NULL DEFAULT FALSE,
			ADD INDEX idx_activity_end_pending (activityEndPending, effectEndDate),
			ADD INDEX idx_affection_end_pending (affectionEndPending, affectionLastsUntilTrigger, affectionEndDate)
	`);

	// Arm ongoing timers, never send reminders for old expirations on deployment.
	await context.sequelize.query(`
		UPDATE players
		SET activityEndPending = IF(effectId NOT IN ('none', 'notStarted', 'dead') AND effectEndDate > NOW(), TRUE, FALSE),
		    affectionEndPending = IF(affectionId <> 'none' AND affectionEndDate > NOW(), TRUE, FALSE)
		WHERE effectEndDate > NOW() OR affectionEndDate > NOW()
	`);
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.sequelize.query(`
		ALTER TABLE players
			DROP INDEX idx_activity_end_pending,
			DROP INDEX idx_affection_end_pending,
			DROP COLUMN activityEndPending,
			DROP COLUMN affectionEndPending
	`);
}
