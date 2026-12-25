import {
	DataTypes, QueryInterface
} from "sequelize";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.createTable("player_apothecary_quotas", {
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
		weekEnd: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		},
		bought: {
			type: DataTypes.INTEGER.UNSIGNED,
			allowNull: false
		}
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.dropTable("player_apothecary_quotas");
}
