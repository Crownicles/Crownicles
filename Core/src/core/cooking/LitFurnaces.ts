import {
	asMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";

/** How long a furnace burns without being used: longer than a cooking session, short enough to be paid for at each one. */
const FURNACE_BURNING_TIME = minutesToMilliseconds(asMinutes(30));

/** The furnaces the players lit, until they burn out: only Core knows whether the wood was paid, never the front end. */
const litFurnaces = new Map<string, NodeJS.Timeout>();

/**
 * Light the furnace of a player, or keep it burning
 * @param keycloakId
 */
export function keepFurnaceLit(keycloakId: string): void {
	clearTimeout(litFurnaces.get(keycloakId));
	const burnOut = setTimeout(() => litFurnaces.delete(keycloakId), FURNACE_BURNING_TIME);
	burnOut.unref();
	litFurnaces.set(keycloakId, burnOut);
}

export function isFurnaceLit(keycloakId: string): boolean {
	return litFurnaces.has(keycloakId);
}
