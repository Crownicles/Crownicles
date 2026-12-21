import {
	DataTypes, QueryInterface
} from "sequelize";

/*
 * The affection of each player fighter (an id of the alterations table), the outcome of its starting state (0 none,
 * 1 set, 2 avoided by the weapon) and whether the weapon of the opposite element softened its background effects (the
 * frost aspect brings the fever down). Null when the fighter had no affection, and for the fights logged before.
 * A king guard never has an affection: only the player is logged against it
 */
const AFFECTION_ID = DataTypes.INTEGER;
const STARTING_STATE = DataTypes.TINYINT.UNSIGNED;
const SOFTENED = DataTypes.BOOLEAN;

const COLUMNS = [
	{
		table: "fights_results", column: "fightInitiatorAffectionId", type: AFFECTION_ID
	},
	{
		table: "fights_results", column: "fightInitiatorStartingState", type: STARTING_STATE
	},
	{
		table: "fights_results", column: "fightInitiatorAffectionSoftened", type: SOFTENED
	},
	{
		table: "fights_results", column: "player2AffectionId", type: AFFECTION_ID
	},
	{
		table: "fights_results", column: "player2StartingState", type: STARTING_STATE
	},
	{
		table: "fights_results", column: "player2AffectionSoftened", type: SOFTENED
	},
	{
		table: "king_guard_fights_results", column: "affectionId", type: AFFECTION_ID
	},
	{
		table: "king_guard_fights_results", column: "startingState", type: STARTING_STATE
	},
	{
		table: "king_guard_fights_results", column: "affectionSoftened", type: SOFTENED
	}
];

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	for (const {
		table, column, type
	} of COLUMNS) {
		await context.addColumn(table, column, {
			type,
			allowNull: true
		});
	}
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	for (const {
		table, column
	} of COLUMNS) {
		await context.removeColumn(table, column);
	}
}
