import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import Player from "../database/game/models/Player";
import { PlayerTalismans } from "../database/game/models/PlayerTalismans";
import { notifyQuestStepCompleted } from "./Quests";
import { getCurrentVeilStep } from "./VeilTalismanQuest";

/**
 * Complete the current step of the veil talisman quest and tell the player, the last one giving the talisman.
 * The next step counts from now on, except the first one, which Brann entrusts later
 * @param player - Its lock guards its talismans
 * @param talismans
 * @param response
 */
export async function completeVeilStepUnderLock(player: Locked<Player>, talismans: PlayerTalismans, response: CrowniclesPacket[]): Promise<void> {
	const stepId = getCurrentVeilStep(talismans);
	if (!stepId) {
		return;
	}
	const isFirstStep = talismans.veilQuestStep === 0;
	talismans.veilQuestStep++;
	talismans.veilQuestStepDate = isFirstStep ? null : new Date();
	talismans.hasVeilTalisman = talismans.veilQuestStep >= QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN].length;
	await talismans.save();
	await notifyQuestStepCompleted(response, player, {
		questId: QUEST_IDS.VEIL_TALISMAN, stepId
	});
}
