import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { SpecialItemId } from "../../../../../../Lib/src/types/SpecialItem";

export class PlayerSpecialItem extends Model {
	declare readonly playerId: number;

	declare readonly itemId: SpecialItemId;

	declare updatedAt: Date;

	declare createdAt: Date;
}

export class PlayerSpecialItems {
	static async getOfPlayer(playerId: number): Promise<SpecialItemId[]> {
		const items = await PlayerSpecialItem.findAll({ where: { playerId } });
		return items.map(item => item.itemId);
	}

	static async has(playerId: number, itemId: SpecialItemId): Promise<boolean> {
		return await PlayerSpecialItem.findOne({
			where: {
				playerId, itemId
			}
		}) !== null;
	}

	/**
	 * Give an item to a player
	 * @returns true if the item was given, false if the player already had it
	 */
	static async give(playerId: number, itemId: SpecialItemId): Promise<boolean> {
		const [, created] = await PlayerSpecialItem.findOrCreate({
			where: {
				playerId, itemId
			}
		});
		return created;
	}

	static async remove(playerId: number, itemId: SpecialItemId): Promise<void> {
		await PlayerSpecialItem.destroy({
			where: {
				playerId, itemId
			}
		});
	}
}

export function initModel(sequelize: Sequelize): void {
	PlayerSpecialItem.init({
		playerId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		itemId: {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			primaryKey: true
		},
		updatedAt: { type: DataTypes.DATE },
		createdAt: { type: DataTypes.DATE }
	}, {
		sequelize,
		tableName: "player_special_items",
		freezeTableName: true
	});
}

export default PlayerSpecialItem;
