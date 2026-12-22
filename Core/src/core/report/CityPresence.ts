import {
	Player, Players
} from "../database/game/models/Player";
import { Homes } from "../database/game/models/Home";
import { Apartments } from "../database/game/models/Apartment";
import { Guilds } from "../database/game/models/Guild";
import { City } from "../../data/City";
import { getReportCity } from "./ReportViewService";

/*
 * The menus of a city act through packets of their own, which any front end can send at any time: what a menu used to
 * guarantee by being open is checked again here before the action runs.
 */

type CityVisitor = {
	player: Player; city: City;
};

function isWelcome(player: Player): boolean {
	return !player.banned && !player.isDead();
}

/**
 * The player and the city whose doors are open to them right now, null when they are elsewhere, dead, banned or held
 * back by an alteration
 * @param keycloakId
 */
async function findCityVisitor(keycloakId: string): Promise<CityVisitor | null> {
	const player = await Players.getByKeycloakId(keycloakId);
	const city = player && isWelcome(player) ? getReportCity(player, new Date()) : null;
	return player && city
		? {
			player, city
		}
		: null;
}

export async function isInOpenCity(keycloakId: string): Promise<boolean> {
	return await findCityVisitor(keycloakId) !== null;
}

/**
 * Whether the player stands where their home is, or in a city where one of their apartments opens its chest and kitchen
 * @param keycloakId
 */
export async function isAtLodging(keycloakId: string): Promise<boolean> {
	const visitor = await findCityVisitor(keycloakId);
	const home = visitor ? await Homes.getOfPlayer(visitor.player.id) : null;
	if (!visitor || !home) {
		return false;
	}
	return home.cityId === visitor.city.id || await Apartments.getOfPlayerInCity(visitor.player.id, visitor.city.id) !== null;
}

export async function isAtGuildDomain(keycloakId: string): Promise<boolean> {
	const visitor = await findCityVisitor(keycloakId);
	const guild = visitor?.player.guildId ? await Guilds.getById(visitor.player.guildId) : null;
	return visitor !== null && guild?.domainCityId === visitor.city.id;
}
