import Player from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import { MapLinkDataController } from "../../data/MapLink";

/**
 * Put a player stopped in a city back at the start of the road leading to it. There, a report plays an event instead of
 * opening the menu of the city
 */
export async function leaveCity(player: Player): Promise<void> {
	const link = MapLinkDataController.instance.getById(player.mapLinkId);
	if (player.insideCity && link) {
		await Maps.startTravel(player, link, Date.now());
	}
}

/**
 * Check that the player can meet an event
 * @throws Error if they are dead
 */
export function requireAlive(player: Player): void {
	if (player.isDead()) {
		throw new Error("Vous êtes mort, aucun événement ne peut se déclencher ! Utilisez revive.");
	}
}
