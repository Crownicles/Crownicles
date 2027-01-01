import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { findPlayerById } from "../../../../core/testCommands/PlayerSearch";
import {
	linkPlayerToDiscordId, transferSessionToPlayer
} from "../../../../core/testCommands/PlayerClaim";

export const commandInfo: ITestCommand = {
	name: "claimid",
	commandFormat: "<playerId> [discordId]",
	typeWaited: {
		playerId: TypeKey.INTEGER,
		discordId: TypeKey.INTEGER
	},
	minArgs: 1,
	description: "Prend le contrôle d'un joueur (par ID en base de données) : son propriétaire le perd. Pour en avoir une copie, utiliser copyplayer"
};

/**
 * Claim a player by database ID, optionally linking to a specific Discord ID
 */
const claimIdTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const playerId = parseInt(args[0], 10);
	const discordId = args.length > 1 ? args[1] : null;

	const targetPlayer = await findPlayerById(playerId);

	if (discordId) {
		return linkPlayerToDiscordId(targetPlayer, targetPlayer.score, discordId);
	}

	if (player.id === targetPlayer.id) {
		throw new Error("Vous êtes déjà ce joueur !");
	}

	return transferSessionToPlayer(player, targetPlayer, `playerId ${playerId}`);
};

commandInfo.execute = claimIdTestCommand;
