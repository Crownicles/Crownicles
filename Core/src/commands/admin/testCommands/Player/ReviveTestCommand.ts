import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import { TravelTime } from "../../../../core/maps/TravelTime";
import { NumberChangeReason } from "../../../../../../Lib/src/constants/LogsConstants";

export const commandInfo: ITestCommand = {
	name: "revive",
	aliases: ["resurrect"],
	description: "Ressuscite le joueur testeur avec toute sa vie, sans la perte de points ni la facture de /revivre. Il reste là où il est mort"
};

/**
 * Bring the player back to life as if the death never happened
 */
const reviveTestCommand: ExecuteTestCommandLike = async player => {
	if (!player.isDead()) {
		throw new Error("Vous n'êtes pas mort !");
	}

	await TravelTime.removeEffect(player, NumberChangeReason.TEST);

	// Nothing left to give back nor to tell about this death
	player.deathEffectId = null;
	player.deathEffectLostTime = 0;
	player.convalescenceNotified = true;
	player.setHealthNoCheck(player.getMaxHealth());
	await player.save();

	return `Vous êtes de retour à la vie avec ${player.getHealthValue()} :heart: !`;
};

commandInfo.execute = reviveTestCommand;
