import {
	DataTypes, QueryInterface
} from "sequelize";

/**
 * The end of each alteration of the players (#5194): why it ended (natural end, bed, meal, cooked remedy, tokens, forced
 * wake, replaced by a fusion…), how long it lasted and how much of its normal duration the end saved, to measure how the
 * players get rid of their alterations. The cause numbers are listed in LogsAlterationEndLogger
 */
const alterationEndAttributes = {
	playerId: {
		type: DataTypes.INTEGER,
		allowNull: false
	},
	alterationId: {
		type: DataTypes.INTEGER,
		allowNull: false
	},
	cause: {
		type: DataTypes.TINYINT.UNSIGNED,
		allowNull: false
	},

	// The alteration that follows it: the part a partial cure left, the affection that replaced it, or the sleep a tiredness ended in
	followingAlterationId: {
		type: DataTypes.INTEGER,
		allowNull: true
	},
	livedMinutes: {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false
	},
	savedMinutes: {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false
	},
	date: {
		type: DataTypes.INTEGER.UNSIGNED,
		allowNull: false
	}
};

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.createTable("players_alteration_ends", alterationEndAttributes);
	await context.addIndex("players_alteration_ends", ["playerId"]);
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.dropTable("players_alteration_ends");
}
