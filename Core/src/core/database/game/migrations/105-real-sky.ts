import {
	DataTypes, QueryInterface
} from "sequelize";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.createTable("sky_events", {
		id: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true,
			autoIncrement: true
		},
		type: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false
		},
		externalId: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false
		},
		startDate: {
			type: DataTypes.DATE,
			allowNull: false
		},
		endDate: {
			type: DataTypes.DATE,
			allowNull: false
		},
		data: {
			type: DataTypes.TEXT,
			allowNull: false
		},
		source: {
			type: DataTypes.STRING(16), // eslint-disable-line new-cap
			allowNull: false
		},
		contributedAt: {
			type: DataTypes.DATE,
			allowNull: true
		},
		createdAt: {
			type: DataTypes.DATE,
			allowNull: false
		},
		updatedAt: {
			type: DataTypes.DATE,
			allowNull: false
		}
	});
	await context.addIndex("sky_events", ["type", "externalId"], { unique: true });
	await context.addIndex("sky_events", ["type", "endDate"]);

	await context.createTable("player_sky_observations", {
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true,
			references: {
				model: "players", key: "id"
			},
			onDelete: "CASCADE",
			onUpdate: "CASCADE"
		},
		skyEventId: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true,
			references: {
				model: "sky_events", key: "id"
			},
			onDelete: "CASCADE",
			onUpdate: "CASCADE"
		},
		eventType: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false
		},
		hazardous: {
			type: DataTypes.BOOLEAN,
			allowNull: false,
			defaultValue: false
		},
		createdAt: {
			type: DataTypes.DATE,
			allowNull: false
		},
		updatedAt: {
			type: DataTypes.DATE,
			allowNull: false
		}
	});

	await context.createTable("player_special_items", {
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true,
			references: {
				model: "players", key: "id"
			},
			onDelete: "CASCADE",
			onUpdate: "CASCADE"
		},
		itemId: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false,
			primaryKey: true
		},
		createdAt: {
			type: DataTypes.DATE,
			allowNull: false
		},
		updatedAt: {
			type: DataTypes.DATE,
			allowNull: false
		}
	});

	await context.addColumn("pet_entities", "iridescent", {
		type: DataTypes.BOOLEAN,
		allowNull: false,
		defaultValue: false
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("pet_entities", "iridescent");
	await context.dropTable("player_special_items");
	await context.dropTable("player_sky_observations");
	await context.dropTable("sky_events");
}
