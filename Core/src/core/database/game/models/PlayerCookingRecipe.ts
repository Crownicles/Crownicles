import {
	DataTypes, Model, Op, Sequelize
} from "sequelize";
import Player from "./Player";
import { CookingRecipeDataController } from "../../../../data/CookingRecipeData";
import { RemedyPotion } from "../../../../data/Potion";
import { Locked } from "../../../../../../Lib/src/locks/withLockedEntities";
import { CrowniclesPacket } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import { withLockedPlayerAndMissions } from "../../../utils/withLockedPlayerAndMissions";
import {
	FirstDoseMissionTarget, MissionsController
} from "../../../missions/MissionsController";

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

	static async discoverRecipe(player: Player, recipeId: string, sourceMapId?: number, target: FirstDoseMissionTarget = []): Promise<boolean> {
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
		return withLockedPlayerAndMissions(player.id, async locked => {
			const [recipe, created] = await insert();
			if (created && await recipe.deliverUnderLock(locked, dose)) {
				await MissionsController.updateFirstDoseMissionUnderLock(locked, target, player);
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

	static async collectFirstDoses(playerId: number, response: CrowniclesPacket[] = []): Promise<Player | undefined> {
		if (!await PlayerCookingRecipe.pendingDoseCount(playerId)) {
			return undefined;
		}
		return withLockedPlayerAndMissions(playerId, async locked => {
			const pending = await PlayerCookingRecipe.findAll({
				where: {
					playerId, firstDosePending: { [Op.gt]: 0 }
				},
				order: [["recipeId", "ASC"]],
				lock: true
			});
			if (await PlayerCookingRecipe.deliverPendingUnderLock(locked, pending)) {
				await MissionsController.updateFirstDoseMissionUnderLock(locked, response);
			}
			return locked;
		});
	}

	private static async deliverPendingUnderLock(player: Locked<Player>, pending: PlayerCookingRecipe[]): Promise<boolean> {
		const affection = player.getAffection();
		const doses = pending.map(recipe => {
			const dose = CookingRecipeDataController.instance.getFirstDose(recipe.recipeId);
			if (!dose) {
				throw new Error(`Missing first dose for recipe ${recipe.recipeId}`);
			}
			return {
				recipe, dose, useful: Boolean(affection?.isCuredBy(dose.remedy))
			};
		});

		// Stable sort preserves recipe order within both groups, including when there is no affection.
		doses.sort((a, b) => Number(b.useful) - Number(a.useful));
		let delivered = false;
		for (const {
			recipe, dose
		} of doses) {
			while (recipe.firstDosePending > 0) {
				if (!await recipe.deliverUnderLock(player, dose)) {
					return delivered;
				}
				delivered = true;
			}
		}
		return delivered;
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
