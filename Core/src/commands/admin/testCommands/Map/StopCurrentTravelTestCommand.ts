import { Maps } from "../../../../core/maps/Maps";
import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";

export const commandInfo: ITestCommand = {
	name: "stopcurrenttravel",
	aliases: ["stravel", "stoptravel"],
	description: "Remet le voyage en cours à son début : le joueur repart pour toute la durée du trajet. Pour arriver à destination, utiliser advancetravel"
};

/**
 * Stop your current travel
 */
const stopCurrentTravelTestCommand: ExecuteTestCommandLike = async player => {
	if (!Maps.isTravelling(player)) {
		throw new Error("Erreur stoptravel : vous ne voyagez pas actuellement !");
	}
	await Maps.stopTravel(player);
	return "Votre voyage en cours est reparti de son début !";
};

commandInfo.execute = stopCurrentTravelTestCommand;
