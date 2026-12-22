import {
	DataTypes, QueryInterface
} from "sequelize";

/** The notifications Discord gained since the app settings were created. */
const NOTIFICATION_COLUMNS = [
	"gardenPlantReady",
	"gardenAllPlantsReady",
	"royalLetter",
	"alterationsEnded"
];

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	for (const column of NOTIFICATION_COLUMNS) {
		await context.addColumn("app_notification_preferences", column, {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: true
		});
	}
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	for (const column of [...NOTIFICATION_COLUMNS].reverse()) {
		await context.removeColumn("app_notification_preferences", column);
	}
}
