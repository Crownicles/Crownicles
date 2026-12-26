import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	BIG_EVENT_DATA_KINDS, ITEM_DATA_KINDS, REPORT_COLLECTOR_DATA_KINDS,
	SMALL_EVENT_DATA_KINDS, CITY_DATA_KINDS, SHOP_DATA_KINDS, GUILD_DATA_KINDS, PLAYER_UTILITY_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";

const ADVENTURE_COLLECTOR_TYPES = new Set<string>([
	BIG_EVENT_DATA_KINDS.COLLECTOR,
	CITY_DATA_KINDS.CITY,
	SHOP_DATA_KINDS.COLLECTOR,
	SHOP_DATA_KINDS.SKIP_MISSION,
	SHOP_DATA_KINDS.BUY_SLOT,
	REPORT_COLLECTOR_DATA_KINDS.DESTINATION,
	REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS,
	REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL,
	REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT,
	REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT,
	ITEM_DATA_KINDS.CHOICE,
	ITEM_DATA_KINDS.ACCEPT,
	...Object.values(SMALL_EVENT_DATA_KINDS)
]);

/**
 * Collectors which are part of the report journey belong in the Adventure tab rather than in the
 * application-wide fallback prompt. Keeping this decision on the wire kind prevents a screen from
 * guessing where a server initiated collector came from.
 */
export function isAdventureCollector(collector: ReactionCollectorCreation): boolean {
	return ADVENTURE_COLLECTOR_TYPES.has(collector.data.type);
}

/** The refund offered after a guild food purchase is asked inside the guild shop, where the purchase was made. */
export function isGuildShopCollector(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === GUILD_DATA_KINDS.REIMBURSE;
}

export function isBigEventCollector(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === BIG_EVENT_DATA_KINDS.COLLECTOR;
}

/** What a button of the journey asks to confirm is a sheet over the report, never a screen of its own. */
export function isReportConfirmationCollector(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS || collector.data.type === REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL;
}

/** What coming back to life costs is asked by the death screen, the only thing a dead character sees. */
export function isRespawnCollector(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === PLAYER_UTILITY_DATA_KINDS.RESPAWN;
}

/** A find must be kept or left before anything else: it always takes the whole screen, whatever tab is open. */
export function isFoundItemCollector(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === ITEM_DATA_KINDS.CHOICE || collector.data.type === ITEM_DATA_KINDS.ACCEPT;
}

export function isAdventureScreenCollector(collector: ReactionCollectorCreation): boolean {
	return isAdventureCollector(collector) && !isReportConfirmationCollector(collector) && !isFoundItemCollector(collector);
}

/** A city is a place to stay, browsed at leisure: unlike an event, it does not hold the player on the adventure tab. */
export function holdsAdventureTab(collector: ReactionCollectorCreation): boolean {
	return isAdventureScreenCollector(collector) && collector.data.type !== CITY_DATA_KINDS.CITY;
}
