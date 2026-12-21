import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { LoggedFightStartingState } from "../LogsFightAffections";

export const KING_GUARD_FIGHT_WINNER = {
	DRAW: 0,
	PLAYER: 1,
	GUARD: 2
} as const;

export type KingGuardFightWinner = typeof KING_GUARD_FIGHT_WINNER[keyof typeof KING_GUARD_FIGHT_WINNER];

export class LogsKingGuardFightsResults extends Model {
	declare readonly id: number;

	declare readonly playerId: number;

	declare readonly classId: number;

	declare readonly guardClassId: number;

	declare readonly guardLevel: number;

	// Level of the player when the opponent level was chosen, null for the fights logged before it was recorded
	declare readonly playerLevel: number | null;

	// Guard of the library and hidden ratings before the fight with their change, null before the library or when the update failed
	declare readonly guardId: number | null;

	declare readonly playerGuardGlory: number | null;

	declare readonly playerGuardGloryChange: number | null;

	declare readonly guardGlory: number | null;

	declare readonly guardGloryChange: number | null;

	/*
	 * Affection of the player (id of the alterations table), the outcome of its starting state and whether the weapon
	 * softened its background effects, null without affection
	 */
	declare readonly affectionId: number | null;

	declare readonly startingState: LoggedFightStartingState | null;

	declare readonly affectionSoftened: boolean | null;

	declare readonly turn: number;

	declare readonly winner: KingGuardFightWinner;

	declare readonly date: number;
}

export function initModel(sequelize: Sequelize): void {
	LogsKingGuardFightsResults.init({
		id: {
			type: DataTypes.INTEGER,
			primaryKey: true,
			autoIncrement: true
		},
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false
		},
		classId: {
			type: DataTypes.SMALLINT.UNSIGNED,
			allowNull: false
		},
		guardClassId: {
			type: DataTypes.SMALLINT.UNSIGNED,
			allowNull: false
		},
		guardLevel: {
			type: DataTypes.SMALLINT.UNSIGNED,
			allowNull: false
		},
		playerLevel: {
			type: DataTypes.SMALLINT.UNSIGNED,
			allowNull: true
		},
		guardId: {
			type: DataTypes.SMALLINT.UNSIGNED,
			allowNull: true
		},
		playerGuardGlory: {
			type: DataTypes.INTEGER,
			allowNull: true
		},
		playerGuardGloryChange: {
			type: DataTypes.SMALLINT,
			allowNull: true
		},
		guardGlory: {
			type: DataTypes.INTEGER,
			allowNull: true
		},
		guardGloryChange: {
			type: DataTypes.SMALLINT,
			allowNull: true
		},
		affectionId: {
			type: DataTypes.INTEGER,
			allowNull: true
		},
		startingState: {
			type: DataTypes.TINYINT.UNSIGNED,
			allowNull: true
		},
		affectionSoftened: {
			type: DataTypes.BOOLEAN,
			allowNull: true
		},
		turn: {
			type: DataTypes.TINYINT.UNSIGNED,
			allowNull: false
		},
		winner: {
			type: DataTypes.TINYINT.UNSIGNED,
			allowNull: false
		},
		date: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		}
	}, {
		sequelize,
		tableName: "king_guard_fights_results",
		freezeTableName: true,
		timestamps: false
	});
}
