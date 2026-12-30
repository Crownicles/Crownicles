import {
	DataTypes, Model, Sequelize
} from "sequelize";

/**
 * The end of an alteration of a player: why it ended, how long it lasted and how much of its normal duration the end saved
 */
export class LogsPlayersAlterationEnds extends Model {
	declare readonly playerId: number;

	// Id of the alteration in the alterations table
	declare readonly alterationId: number;

	// Number of the cause in LOGGED_ALTERATION_END_CAUSES
	declare readonly cause: number;

	// The alteration that follows it: the part a partial cure left, the affection that replaced it, or the sleep a tiredness ended in
	declare readonly followingAlterationId: number | null;

	// Minutes the alteration lasted, until its trigger for an affection
	declare readonly livedMinutes: number;

	// Minutes left before its normal end when it ended, 0 when it ended after
	declare readonly savedMinutes: number;

	declare readonly date: number;
}

export function initModel(sequelize: Sequelize): void {
	LogsPlayersAlterationEnds.init({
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
	}, {
		sequelize,
		tableName: "players_alteration_ends",
		freezeTableName: true,
		timestamps: false
	}).removeAttribute("id");
}
