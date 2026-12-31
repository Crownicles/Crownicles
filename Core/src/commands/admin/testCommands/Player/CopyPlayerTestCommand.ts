import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import Player from "../../../../core/database/game/models/Player";
import { copyPlayer } from "../../../../core/testCommands/PlayerCopy";
import { KeycloakUtils } from "../../../../../../Lib/src/keycloak/KeycloakUtils";
import { KeycloakUser } from "../../../../../../Lib/src/keycloak/KeycloakUser";
import { searchByName } from "../../../../../../Lib/src/utils/NameSearchUtils";
import { loadKeycloakConfig } from "./ClaimScoreTestCommand";

export const commandInfo: ITestCommand = {
	name: "copyplayer",
	aliases: ["copyaccount", "cplayer"],
	commandFormat: "<pseudo>",
	typeWaited: { pseudo: TypeKey.STRING },
	description: "Remplace votre personnage par une copie de celui d'un autre joueur, qui garde le sien. Tout est copié sauf la guilde et l'expédition en cours. Pseudo sans espace, une faute de frappe est tolérée ; un ID de joueur marche aussi"
};

const PLAYER_ID_PATTERN = /^\d+$/u;

type NamedPlayer = {
	player: Player;
	name: string;
};

function getGameUsername(user: KeycloakUser): string {
	return user.attributes?.gameUsername?.[0] ?? "";
}

async function findPlayerById(id: number): Promise<NamedPlayer> {
	const player = await Player.findByPk(id);
	if (!player) {
		throw new Error(`Aucun joueur n'a l'ID ${id} !`);
	}
	return {
		player, name: `#${id}`
	};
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

async function findPlayerByName(name: string): Promise<NamedPlayer> {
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

/**
 * Replace the player with a copy of another one
 */
const copyPlayerTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const source = PLAYER_ID_PATTERN.test(args[0])
		? await findPlayerById(parseInt(args[0], 10))
		: await findPlayerByName(args[0]);
	if (source.player.id === player.id) {
		throw new Error("Vous êtes déjà ce joueur !");
	}

	await copyPlayer(source.player, player);

	return `Votre personnage est maintenant une copie de ${source.name} (niveau ${player.level}) !`;
};

commandInfo.execute = copyPlayerTestCommand;
