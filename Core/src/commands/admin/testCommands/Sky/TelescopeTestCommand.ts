import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import { PlayerSpecialItems } from "../../../../core/database/game/models/PlayerSpecialItem";
import { SPECIAL_ITEMS } from "../../../../../../Lib/src/types/SpecialItem";

export const commandInfo: ITestCommand = {
	name: "telescope",
	commandFormat: "",
	typeWaited: {},
	description: "Donne la lunette de l'astronome, ou la retire si vous l'avez déjà"
};

const telescopeTestCommand: ExecuteTestCommandLike = async player => {
	if (await PlayerSpecialItems.give(player.id, SPECIAL_ITEMS.TELESCOPE)) {
		return "Vous avez reçu la lunette !";
	}
	await PlayerSpecialItems.remove(player.id, SPECIAL_ITEMS.TELESCOPE);
	return "La lunette vous a été retirée !";
};

commandInfo.execute = telescopeTestCommand;
