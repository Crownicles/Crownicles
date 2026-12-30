/*
 * What of the sky reaches the road a player is on: the aurora lighting it, the crater of a fireball
 */
import Player from "../database/game/models/Player";
import {
	SkyEvent, SkyEvents
} from "../database/game/models/SkyEvent";
import { PlayerSkyObservations } from "../database/game/models/PlayerSkyObservation";
import { MapLinkDataController } from "../../data/MapLink";
import { MapLocationDataController } from "../../data/MapLocation";
import { SKY_EVENT_TYPES } from "../../../../Lib/src/constants/SkyConstants";
import { isBandLit } from "./SkyPlanning";

/**
 * The two ends of the road the player is on
 */
function getRoadEnds(player: Player): number[] {
	const link = player.mapLinkId ? MapLinkDataController.instance.getById(player.mapLinkId) : undefined;
	return link ? [link.startMap, link.endMap] : [];
}

/**
 * Whether the aurora of the event is seen from one end of the road of the player
 */
export function isUnderAurora(player: Player, aurora: SkyEvent): boolean {
	const { band } = aurora.getPayload<typeof SKY_EVENT_TYPES.AURORA>();
	return getRoadEnds(player).some(mapId => {
		const location = MapLocationDataController.instance.getById(mapId);
		return location !== undefined && isBandLit(location.auroraBand, band);
	});
}

/**
 * Whether an aurora is lighting the road of the player right now: pets found there keep its colors
 */
export async function isAuroraNightOnRoad(player: Player, now: Date = new Date()): Promise<boolean> {
	const auroras = await SkyEvents.getActive([SKY_EVENT_TYPES.AURORA], now);
	return auroras.some(aurora => isUnderAurora(player, aurora));
}

function fellOnRoad(fireball: SkyEvent, roadEnds: number[]): boolean {
	const {
		startMapId, endMapId
	} = fireball.getPayload<typeof SKY_EVENT_TYPES.FIREBALL>();
	return roadEnds.includes(startMapId) && roadEnds.includes(endMapId);
}

/**
 * The fireball whose crater is on the road of the player, unless they already searched it
 */
export async function findCraterOnRoad(player: Player, now: Date = new Date()): Promise<SkyEvent | null> {
	const ends = getRoadEnds(player);
	if (ends.length === 0) {
		return null;
	}
	const fireballs = await SkyEvents.getActive([SKY_EVENT_TYPES.FIREBALL], now);
	for (const fireball of fireballs.filter(candidate => fellOnRoad(candidate, ends))) {
		if (!await PlayerSkyObservations.hasObserved(player.id, fireball.id)) {
			return fireball;
		}
	}
	return null;
}
