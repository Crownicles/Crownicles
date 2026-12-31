import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import Player from "../../../../core/database/game/models/Player";
import {
	linkPlayerToDiscordId, transferSessionToPlayer
} from "../../../../core/testCommands/PlayerClaim";

export const commandInfo: ITestCommand = {
	name: "claimscore",
	aliases: ["claim"],
	commandFormat: "<score> [discordId]",
	typeWaited: {
		score: TypeKey.INTEGER,
		discordId: TypeKey.INTEGER
	},
	minArgs: 1,
	description: "Prend le contrôle d'un joueur (par score) : son propriétaire le perd. Avec un discordId, le donne à cet utilisateur Discord. Pour en avoir une copie, utiliser copyplayer"
};

/**
 * Find and validate a unique player with the given score
 * @throws Error if no player found or multiple players have the same score
 */
async function findUniquePlayerByScore(targetScore: number): Promise<Player> {
	const playersWithScore = await Player.findAll({
		where: { score: targetScore },
		limit: 5
	});

	if (playersWithScore.length === 0) {
		throw new Error(`Aucun joueur trouvé avec le score ${targetScore} !`);
	}

	if (playersWithScore.length > 1) {
		const playerList = playersWithScore
			.map(p => `#${p.id} (lvl ${p.level})`)
			.join(", ");
		throw new Error(`Plusieurs joueurs ont ce score : ${playerList}. Utilisez claimid <id> pour claim par ID joueur.`);
	}

	return playersWithScore[0];
}

/**
 * Claim a player by score, optionally linking to a specific Discord ID
 */
const claimScoreTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const targetScore = parseInt(args[0], 10);
	const discordId = args.length > 1 ? args[1] : null;

	const targetPlayer = await findUniquePlayerByScore(targetScore);

	if (discordId) {
		return linkPlayerToDiscordId(targetPlayer, targetScore, discordId);
	}

	if (player.id === targetPlayer.id) {
		throw new Error("Vous êtes déjà ce joueur !");
	}

	return transferSessionToPlayer(player, targetPlayer, `score ${targetScore}`);
};

commandInfo.execute = claimScoreTestCommand;
