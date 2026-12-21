import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import {
	asMinutes, minutesToMilliseconds
} from "../../../../../../Lib/src/utils/TimeUtils";

export const commandInfo: ITestCommand = {
	name: "advanceaffection",
	aliases: ["aaffection"],
	commandFormat: "<time>",
	typeWaited: { time: TypeKey.INTEGER },
	description: "Fait avancer l'affection du joueur testeur de X minutes, comme si ce temps était passé. Son trajet n'avance pas. L'affection dure toujours au moins jusqu'à la fin du prochain event (ou au prochain choix de destination pour une destination au hasard)"
};

/**
 * Move the affection of your player in the past
 */
const advanceAffectionTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const {
		affectionStartDate, affectionEndDate
	} = player;
	if (!affectionStartDate || !affectionEndDate) {
		throw new Error("Erreur advanceaffection : vous n'avez pas d'affection !");
	}
	const time = minutesToMilliseconds(asMinutes(parseInt(args[0], 10)));
	player.affectionStartDate = new Date(affectionStartDate.valueOf() - time);
	player.affectionEndDate = new Date(affectionEndDate.valueOf() - time);
	await player.save();
	return `Vous avez avancé votre affection de ${args[0]} minutes !`;
};

commandInfo.execute = advanceAffectionTestCommand;
