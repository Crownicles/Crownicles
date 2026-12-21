import {
	DataTypes, Model, Op, Sequelize
} from "sequelize";
import Player from "./Player";
import { CookingRecipeDataController } from "../../../../data/CookingRecipeData";
import { RemedyPotion } from "../../../../data/Potion";
import { Locked } from "../../../../../../Lib/src/locks/withLockedEntities";

export class PlayerCookingRecipe extends Model {
	declare readonly playerId: number;

	declare readonly recipeId: string;

	declare readonly sourceMapId: number | null;

	declare firstDosePending: number;

	static async isRecipeDiscovered(player: Player, recipeId: string): Promise<boolean> {
		const count = await PlayerCookingRecipe.count({
			where: {
				playerId: player.id,
				recipeId
			}
		});
		return count > 0;
	}

	static async discoverRecipe(player: Player, recipeId: string, sourceMapId?: number): Promise<boolean> {
		const dose = CookingRecipeDataController.instance.getFirstDose(recipeId);
		const insert = (): Promise<[PlayerCookingRecipe, boolean]> => PlayerCookingRecipe.findOrCreate({
			where: {
				playerId: player.id, recipeId
			},
			defaults: {
				sourceMapId: sourceMapId ?? null, firstDosePending: dose ? 1 : 0
			}
		});
		if (!dose) {
			const [, created] = await insert();
			return created;
		}
		return Player.withLocked(player.id, async locked => {
			const [recipe, created] = await insert();
			if (created) {
				await recipe.deliverUnderLock(locked, dose);
			}
			return created;
		});
	}

	private async deliverUnderLock(player: Locked<Player>, dose: RemedyPotion): Promise<boolean> {
		if (!await player.giveItem(dose)) {
			return false;
		}
		await this.update({ firstDosePending: this.firstDosePending - 1 });
		return true;
	}

	static async pendingDoseCount(playerId: number): Promise<number> {
		return await PlayerCookingRecipe.sum("firstDosePending", { where: { playerId } }) ?? 0;
	}

	static async collectFirstDoses(playerId: number): Promise<void> {
		if (!await PlayerCookingRecipe.pendingDoseCount(playerId)) {
			return;
		}
		await Player.withLocked(playerId, async locked => {
			const pending = await PlayerCookingRecipe.findAll({
				where: {
					playerId, firstDosePending: { [Op.gt]: 0 }
				},
				order: [["recipeId", "ASC"]],
				lock: true
			});
			for (const recipe of pending) {
				const dose = CookingRecipeDataController.instance.getFirstDose(recipe.recipeId);
				if (!dose) {
					throw new Error(`Missing first dose for recipe ${recipe.recipeId}`);
				}
				while (recipe.firstDosePending > 0) {
					if (!await recipe.deliverUnderLock(locked, dose)) {
						return;
					}
				}
			}
		});
	}

	static async hasDiscoveredFromMapId(player: Player, mapId: number): Promise<boolean> {
		const count = await PlayerCookingRecipe.count({
			where: {
				playerId: player.id,
				sourceMapId: mapId
			}
		});
		return count > 0;
	}

	static async getDiscoveredRecipeIds(player: Player): Promise<string[]> {
		const recipes = await PlayerCookingRecipe.findAll({
			where: { playerId: player.id }
		});
		return recipes.map(r => r.recipeId);
	}
}

export function initModel(sequelize: Sequelize): void {
	PlayerCookingRecipe.init({
		playerId: {
			type: DataTypes.INTEGER,
			allowNull: false,
			primaryKey: true
		},
		recipeId: {
			type: DataTypes.STRING(64), // eslint-disable-line new-cap
			allowNull: false,
			primaryKey: true
		},
		firstDosePending: {
			type: DataTypes.TINYINT.UNSIGNED,
			allowNull: false,
			defaultValue: 0
		},
		sourceMapId: {
			type: DataTypes.INTEGER,
			allowNull: true,
			defaultValue: null
		}
	}, {
		sequelize,
		tableName: "player_cooking_recipes",
		freezeTableName: true,
		timestamps: false
	});
}

export default PlayerCookingRecipe;
