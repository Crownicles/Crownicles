import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { copyPlayer } from "../../../../core/testCommands/PlayerCopy";
import {
	findPlayerById, findPlayerByName, NamedPlayer
} from "../../../../core/testCommands/PlayerSearch";

export const commandInfo: ITestCommand = {
	name: "copyplayer",
	aliases: ["copyaccount", "cplayer"],
	commandFormat: "<pseudo>",
	typeWaited: { pseudo: TypeKey.STRING },
	description: "Remplace votre personnage par une copie de celui d'un autre joueur, qui garde le sien. Tout est copié sauf la guilde et l'expédition en cours. Pseudo sans espace, une faute de frappe est tolérée ; un ID de joueur marche aussi"
};

const PLAYER_ID_PATTERN = /^\d+$/u;

async function findSource(pseudoOrId: string): Promise<NamedPlayer> {
	return PLAYER_ID_PATTERN.test(pseudoOrId)
		? {
			player: await findPlayerById(parseInt(pseudoOrId, 10)), name: `#${pseudoOrId}`
		}
		: await findPlayerByName(pseudoOrId);
}

/**
 * Replace the player with a copy of another one
 */
const copyPlayerTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const source = await findSource(args[0]);
	if (source.player.id === player.id) {
		throw new Error("Vous êtes déjà ce joueur !");
	}

	await copyPlayer(source.player, player);

	return `Votre personnage est maintenant une copie de ${source.name} (niveau ${player.level}) !`;
};

commandInfo.execute = copyPlayerTestCommand;
