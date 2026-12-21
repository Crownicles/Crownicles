import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import {
	getMinCookingLevelForRecipeLevel, RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";
import {
	ProgressionRecipeSource, RecipeDiscoveryService
} from "./RecipeDiscoveryService";
import PlayerCookingRecipe from "../database/game/models/PlayerCookingRecipe";
import { Settings } from "../database/game/models/Setting";
import { MapCache } from "../maps/MapCache";
import { CookingRecipeDataController } from "../../data/CookingRecipeData";
import { getModelSequelize } from "../../../../Lib/src/database/ModelUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

/**
 * Progressions of the player granting recipes
 */
const RECIPE_PROGRESSIONS = [
	"playerLevel",
	"campaign",
	"cookingLevel"
] as const;

type RecipeProgression = typeof RECIPE_PROGRESSIONS[number];

/**
 * Recipe a player is entitled to once one of their progression values reaches the required one
 */
export type RecipeProgressionUnlock = {
	recipeId: string;
	requiredProgress: number;
};

/**
 * Recipes the final island bosses teach, one per boss defeated for the first time, in the order they are taught
 */
export type IslandBossRecipeRules = {
	recipeIds: string[];
	finalBossMapIds: number[];
};

/**
 * Every rule deciding which recipes a player is entitled to without meeting anyone: by their level, their campaign, their cooking level
 * or the final island bosses they defeated
 */
export type RecipeEntitlementRules = Record<RecipeProgression, RecipeProgressionUnlock[]> & {
	islandBoss: IslandBossRecipeRules;
};

/**
 * Recipe to grant to a player
 */
export type RecipeGrant = {
	playerId: number;
	recipeId: string;
};

/**
 * Final island bosses a player defeated, and the recipes of the island bosses they know
 */
export type IslandBossProgress = {
	playerId: number;
	bossesDefeated: number;
	knownRecipeIds: ReadonlySet<string>;
};

/**
 * Insertion of a recipe for every player whose progression reached the required value
 */
const PROGRESSION_GRANT_QUERIES: Readonly<Record<RecipeProgression, string>> = {
	playerLevel: `
		INSERT IGNORE INTO player_cooking_recipes (playerId, recipeId, sourceMapId, firstDosePending)
		SELECT p.id, :recipeId, NULL, :firstDosePending
		FROM players p
		WHERE p.level >= :requiredProgress
	`,
	campaign: `
		INSERT IGNORE INTO player_cooking_recipes (playerId, recipeId, sourceMapId, firstDosePending)
		SELECT pmi.playerId, :recipeId, NULL, :firstDosePending
		FROM player_missions_info pmi
		WHERE LENGTH(pmi.campaignBlob) - LENGTH(REPLACE(pmi.campaignBlob, '1', '')) >= :requiredProgress
	`,
	cookingLevel: `
		INSERT IGNORE INTO player_cooking_recipes (playerId, recipeId, sourceMapId, firstDosePending)
		SELECT p.id, :recipeId, NULL, :firstDosePending
		FROM players p
		WHERE p.cookingLevel >= :requiredProgress
	`
};

function toProgressionUnlocks(source: ProgressionRecipeSource): RecipeProgressionUnlock[] {
	return RecipeDiscoveryService.getProgressionUnlocks(source)
		.map(unlock => ({
			recipeId: unlock.recipe.id,
			requiredProgress: unlock.requiredProgress
		}));
}

function getCookingLevelUnlocks(): RecipeProgressionUnlock[] {
	return RecipeDiscoveryService.getCookingLevelRecipes()
		.flatMap(recipe => {
			const requiredProgress = getMinCookingLevelForRecipeLevel(recipe.level);
			return requiredProgress === null
				? []
				: [
					{
						recipeId: recipe.id,
						requiredProgress
					}
				];
		});
}

/**
 * Rules read from the recipe data and the constants of the game, the ones the game applies when the players progress
 */
export function getRecipeEntitlementRules(): RecipeEntitlementRules {
	return {
		playerLevel: toProgressionUnlocks(RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE),
		campaign: toProgressionUnlocks(RecipeDiscoverySource.CAMPAIGN_MILESTONE),
		cookingLevel: getCookingLevelUnlocks(),
		islandBoss: {
			recipeIds: RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.ISLAND_BOSS).map(recipe => recipe.id),
			finalBossMapIds: MapCache.computeFinalPveBossMapIds().sort((a, b) => a - b)
		}
	};
}

/**
 * Fingerprint of the rules, which changes as soon as a recipe is added to one of these sources, moved between sources,
 * or unlocked at another value
 */
export function getRecipeEntitlementRulesSignature(rules: RecipeEntitlementRules): string {
	return createHash("sha256").update(JSON.stringify(rules))
		.digest("hex");
}

/**
 * Recipes of the island bosses the players are missing: a player is entitled to one recipe per final boss defeated, the first
 * ones in the order the bosses teach them. A boss is defeated when one of the recipes of the player was learned from it,
 * even if that recipe was moved to another source since. A boss beaten once every recipe was already known left no trace:
 * it is not counted here, and still teaches a recipe at its next defeat
 */
export function getMissingIslandBossRecipes(rules: IslandBossRecipeRules, players: readonly IslandBossProgress[]): RecipeGrant[] {
	return players.flatMap(player => {
		const missingCount = Math.min(player.bossesDefeated, rules.recipeIds.length)
			- rules.recipeIds.filter(recipeId => player.knownRecipeIds.has(recipeId)).length;
		return rules.recipeIds
			.filter(recipeId => !player.knownRecipeIds.has(recipeId))
			.slice(0, Math.max(missingCount, 0))
			.map(recipeId => ({
				playerId: player.playerId,
				recipeId
			}));
	});
}

/**
 * A recipe granted here owes its first dose like any recipe learned in game: the player collects it later
 */
function countFirstDoses(recipeId: string): number {
	return CookingRecipeDataController.instance.getFirstDose(recipeId) ? 1 : 0;
}

async function grantProgressionUnlocks(rules: RecipeEntitlementRules, progression: RecipeProgression): Promise<void> {
	for (const unlock of rules[progression]) {
		await getModelSequelize(PlayerCookingRecipe).query(PROGRESSION_GRANT_QUERIES[progression], {
			replacements: {
				...unlock, firstDosePending: countFirstDoses(unlock.recipeId)
			}
		});
	}
}

/**
 * Number of final island bosses a player defeated, as counted by the database
 */
type IslandBossDefeatsRow = {
	playerId: number;
	bossesDefeated: number | bigint;
};

async function readIslandBossProgress(rules: IslandBossRecipeRules): Promise<IslandBossProgress[]> {
	const sequelize = getModelSequelize(PlayerCookingRecipe);
	const defeated = await sequelize.query<IslandBossDefeatsRow>(`
		SELECT playerId, COUNT(DISTINCT sourceMapId) AS bossesDefeated
		FROM player_cooking_recipes
		WHERE sourceMapId IN (:finalBossMapIds)
		GROUP BY playerId
	`, {
		replacements: { finalBossMapIds: rules.finalBossMapIds },
		type: QueryTypes.SELECT
	});
	const known = await sequelize.query<RecipeGrant>(`
		SELECT playerId, recipeId
		FROM player_cooking_recipes
		WHERE recipeId IN (:recipeIds)
	`, {
		replacements: { recipeIds: rules.recipeIds },
		type: QueryTypes.SELECT
	});
	const knownByPlayer = new Map<number, Set<string>>();
	for (const row of known) {
		knownByPlayer.set(row.playerId, (knownByPlayer.get(row.playerId) ?? new Set()).add(row.recipeId));
	}
	return defeated.map(player => ({
		playerId: player.playerId,
		bossesDefeated: Number(player.bossesDefeated),
		knownRecipeIds: knownByPlayer.get(player.playerId) ?? new Set()
	}));
}

async function grantIslandBossRecipes(rules: IslandBossRecipeRules): Promise<void> {
	if (rules.recipeIds.length === 0 || rules.finalBossMapIds.length === 0) {
		return;
	}
	const grants = getMissingIslandBossRecipes(rules, await readIslandBossProgress(rules));
	if (grants.length === 0) {
		return;
	}
	await PlayerCookingRecipe.bulkCreate(grants.map(grant => ({
		...grant,
		sourceMapId: null,
		firstDosePending: countFirstDoses(grant.recipeId)
	})), { ignoreDuplicates: true });
}

/**
 * Grant every player the recipes the rules entitle them to and that they do not know yet. Never revokes a recipe
 */
export async function syncRecipeEntitlements(rules: RecipeEntitlementRules): Promise<void> {
	for (const progression of RECIPE_PROGRESSIONS) {
		await grantProgressionUnlocks(rules, progression);
	}
	await grantIslandBossRecipes(rules.islandBoss);
}

/**
 * Catch the players up on the recipes they are entitled to when the rules changed since the last start of the bot.
 * The game grants these recipes when the players progress: a recipe added to one of these sources, moved into one of them
 * or unlocked at a lower value would otherwise wait for the next progression of the players past it, which may never come
 * (a player who no longer levels up, every island boss already defeated). Changing the recipes then needs no migration.
 * A recipe a player learned stays learned, even when the rules no longer grant it to them: the quest counts it in its current source
 */
export async function syncRecipeEntitlementsIfRulesChanged(): Promise<void> {
	const rules = getRecipeEntitlementRules();
	const signature = getRecipeEntitlementRulesSignature(rules);
	if (await Settings.COOKING_RECIPE_ENTITLEMENT_RULES.getValue() === signature) {
		return;
	}
	await syncRecipeEntitlements(rules);
	await Settings.COOKING_RECIPE_ENTITLEMENT_RULES.setValue(signature);
	CrowniclesLogger.info("Cooking recipe entitlement rules changed: the players were caught up on the recipes they are entitled to");
}
