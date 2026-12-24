import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import {
	asMinutes, minutesToMilliseconds
} from "../../../../../../Lib/src/utils/TimeUtils";
import { advanceAffection } from "../../../../core/alterations/PlayerAlterations";

export const commandInfo: ITestCommand = {
	name: "advancedeath",
	aliases: ["adeath"],
	commandFormat: "<time>",
	typeWaited: { time: TypeKey.INTEGER },
	description: "Recule de X minutes le K.O. du joueur testeur, comme s'il était à terre depuis plus longtemps : /revivre rend 30 % de la vie juste après la mort, puis 5 % de plus par heure, jusqu'à toute la vie après 14 heures"
};

/**
 * Move the death of your player in the past
 */
const advanceDeathTestCommand: ExecuteTestCommandLike = async (player, args) => {
	if (!player.isDead()) {
		throw new Error("Erreur advancedeath : vous n'êtes pas K.O. !");
	}
	const time = minutesToMilliseconds(asMinutes(parseInt(args[0], 10)));
	player.effectEndDate = new Date(player.effectEndDate.valueOf() - time);

	// Frozen since the death: it moves along with it
	advanceAffection(player, time);
	await player.save();
	return `Votre K.O. a reculé de ${args[0]} minutes !`;
};

commandInfo.execute = advanceDeathTestCommand;
