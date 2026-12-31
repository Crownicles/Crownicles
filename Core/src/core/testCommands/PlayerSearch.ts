import Player from "../database/game/models/Player";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { searchByName } from "../../../../Lib/src/utils/NameSearchUtils";
import { loadKeycloakConfig } from "./KeycloakConfigLoader";

export type NamedPlayer = {
	player: Player;
	name: string;
};

function getGameUsername(user: KeycloakUser): string {
	return user.attributes?.gameUsername?.[0] ?? "";
}

/**
 * Find a player by their id in the database
 * @throws Error if there is no such player
 */
export async function findPlayerById(id: number): Promise<Player> {
	const player = await Player.findByPk(id);
	if (!player) {
		throw new Error(`Aucun joueur n'a l'ID ${id} !`);
	}
	return player;
}

/**
 * Every user with a pseudo, whether they played or not
 */
async function getNamedUsers(): Promise<KeycloakUser[]> {
	const keycloakConfig = loadKeycloakConfig();
	if (!keycloakConfig) {
		throw new Error("Impossible de chercher un pseudo : config/keycloak.toml est absent sur ce serveur. Utilisez l'ID du joueur, donné par /test myids.");
	}
	const allUsers = await KeycloakUtils.getAllUsers(keycloakConfig);
	if (allUsers.isError) {
		throw new Error("Impossible de chercher un pseudo : Keycloak ne répond pas.");
	}
	return allUsers.payload.users.filter(getGameUsername);
}

/**
 * Find a player by their pseudo, possibly misspelled
 * @throws Error if nobody or several players have this pseudo
 */
export async function findPlayerByName(name: string): Promise<NamedPlayer> {
	const {
		matches, closest
	} = searchByName(name, await getNamedUsers(), getGameUsername);
	const players = await Player.findAll({ where: { keycloakId: matches.map(user => user.id) } });
	if (players.length === 0) {
		throw new Error(`Aucun joueur ne s'appelle ${name} ! Pseudos les plus proches : ${closest.map(getGameUsername).join(", ")}`);
	}
	if (players.length > 1) {
		throw new Error(`Plusieurs joueurs s'appellent ${name}, utilisez leur ID : ${players.map(({
			id, level
		}) => `${id} (niveau ${level})`).join(", ")}`);
	}
	const [player] = players;
	return {
		player,
		name: matches.filter(({ id }) => id === player.keycloakId)
			.map(getGameUsername)
			.join()
	};
}
