import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { PlayerTalismansManager } from "../../../../core/database/game/models/PlayerTalismans";
import {
	QUEST_IDS, QuestConstants
} from "../../../../../../Lib/src/constants/QuestConstants";
import { getCurrentVeilStep } from "../../../../core/quests/VeilTalismanQuest";

export const commandInfo: ITestCommand = {
	name: "veilquest",
	aliases: ["vq"],
	commandFormat: "<étapes accomplies>",
	typeWaited: { steps: TypeKey.INTEGER },
	description: "Place la quête du Talisman du Voile après ce nombre d'étapes (0 à 8) : Brann confie la suivante tout de suite, et 8 donne le talisman"
};

/**
 * Set the number of steps of the veil talisman quest the player completed
 */
const veilQuestTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const steps = parseInt(args[0], 10);
	const stepCount = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN].length;
	if (steps < 0 || steps > stepCount) {
		throw new Error(`Le nombre d'étapes accomplies doit être compris entre 0 et ${stepCount}.`);
	}
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	talismans.veilQuestStep = steps;
	talismans.veilQuestStepDate = steps === 0 ? null : new Date();
	talismans.hasVeilTalisman = steps === stepCount;
	await talismans.save();
	return `Quête du Talisman du Voile : ${steps}/${stepCount} étapes accomplies, étape en cours : ${getCurrentVeilStep(talismans) ?? "aucune"}.`;
};

commandInfo.execute = veilQuestTestCommand;
