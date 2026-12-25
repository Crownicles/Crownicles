import {
	asMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import type { FurnaceWood } from "../../../../Lib/src/types/CookingTypes";
import type { CookingRecipeId } from "../../../../Lib/src/types/CookingRecipe";

/** How long a furnace burns without being used: longer than a cooking session, short enough to be paid for at each one. */
const FURNACE_BURNING_TIME = minutesToMilliseconds(asMinutes(30));

/** A station as the player saw it: the recipe it offers, and whether it hides it */
type FurnaceStation = {
	recipeId: CookingRecipeId;
	isSecret: boolean;
} | null;

/** What the last wood burnt gave: kept until the next one, so that coming back to the kitchen never draws again */
export type FurnaceDraw = {
	furnacePosition: number;
	daySeed: number;
	stations: FurnaceStation[];
};

type LitFurnace = {
	burnOut: NodeJS.Timeout;
	wood: FurnaceWood;
	draw?: FurnaceDraw;
};

/** The furnaces the players lit, until they burn out: only Core knows whether the wood was paid, never the front end. */
const litFurnaces = new Map<string, LitFurnace>();

function scheduleBurnOut(keycloakId: string): NodeJS.Timeout {
	const burnOut = setTimeout(() => litFurnaces.delete(keycloakId), FURNACE_BURNING_TIME);
	burnOut.unref();
	return burnOut;
}

/**
 * Light the furnace of a player with a new wood, forgetting what the previous one had drawn
 */
export function lightFurnace(keycloakId: string, wood: FurnaceWood): void {
	clearTimeout(litFurnaces.get(keycloakId)?.burnOut);
	litFurnaces.set(keycloakId, {
		burnOut: scheduleBurnOut(keycloakId), wood
	});
}

/**
 * The furnace has just been used: it burns for as long as if it had just been lit
 */
export function keepFurnaceLit(keycloakId: string): void {
	const furnace = litFurnaces.get(keycloakId);
	if (!furnace) {
		return;
	}
	clearTimeout(furnace.burnOut);
	furnace.burnOut = scheduleBurnOut(keycloakId);
}

export function isFurnaceLit(keycloakId: string): boolean {
	return litFurnaces.has(keycloakId);
}

/** The wood burning in the furnace of a player, if it is lit */
export function getFurnaceWood(keycloakId: string): FurnaceWood | undefined {
	return litFurnaces.get(keycloakId)?.wood;
}

/** What the burning furnace drew, unless it was lit again since */
export function getFurnaceDraw(keycloakId: string, furnacePosition: number): FurnaceDraw | undefined {
	const draw = litFurnaces.get(keycloakId)?.draw;
	return draw?.furnacePosition === furnacePosition ? draw : undefined;
}

/** Nothing to remember on a cold furnace: it draws again once lit */
export function rememberFurnaceDraw(keycloakId: string, draw: FurnaceDraw): void {
	const furnace = litFurnaces.get(keycloakId);
	if (furnace) {
		furnace.draw = draw;
	}
}
