/*
 * Rewards of the sky: observations and steps of the sky notebook
 */
import Player from "../database/game/models/Player";
import { PlayerBadgesManager } from "../database/game/models/PlayerBadges";
import { BlessingManager } from "../blessings/BlessingManager";
import { getQuestProgress } from "../quests/Quests";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import {
	QUEST_IDS, QUEST_UPDATE_KINDS, QuestConstants, QuestUpdateKind
} from "../../../../Lib/src/constants/QuestConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { Badge } from "../../../../Lib/src/types/Badge";
import { SkyReward } from "../../../../Lib/src/types/SkyEvent";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";

/**
 * Give a reward of the sky to a locked player, the money blessing being applied once so that the told amount is the given one
 */
export async function giveSkyRewardUnderLock(
	player: Locked<Player>,
	response: CrowniclesPacket[],
	reward: SkyReward
): Promise<SkyReward> {
	const money = BlessingManager.getInstance().applyMoneyBlessing(reward.money);
	if (money > 0) {
		await player.addMoney({
			amount: money, response, reason: NumberChangeReason.SKY, ignoreBlessing: true
		});
	}
	if (reward.experience > 0) {
		await player.addExperience({
			amount: reward.experience, response, reason: NumberChangeReason.SKY
		});
	}
	if (reward.badge) {
		await PlayerBadgesManager.addBadge(player.id, reward.badge);
	}
	return {
		...reward, money
	};
}

export function getSkyNotebookProgress(player: Player): Promise<number> {
	return getQuestProgress(player, QUEST_IDS.SKY_NOTEBOOK);
}

function getUpdateKind(stepsBefore: number, stepsAfter: number): QuestUpdateKind {
	if (stepsAfter >= QuestConstants.STEPS[QUEST_IDS.SKY_NOTEBOOK].length) {
		return QUEST_UPDATE_KINDS.COMPLETED;
	}
	return stepsBefore === 0 ? QUEST_UPDATE_KINDS.OBTAINED : QUEST_UPDATE_KINDS.PROGRESSED;
}

/**
 * Reward the steps of the sky notebook completed since the given progress, the observations made ahead of their step
 * counting at this moment. Must be called under the lock which recorded the observation, so that each step is paid once
 * @returns the given reward, undefined when no step was completed
 */
export async function rewardSkyNotebookUnderLock(
	player: Locked<Player>,
	response: CrowniclesPacket[],
	stepsBefore: number
): Promise<SkyReward | undefined> {
	const stepsAfter = await getSkyNotebookProgress(player);
	if (stepsAfter <= stepsBefore) {
		return undefined;
	}
	const steps = QuestConstants.STEPS[QUEST_IDS.SKY_NOTEBOOK];
	const reward = steps.slice(stepsBefore, stepsAfter)
		.reduce<SkyReward>((total, step) => ({
			money: total.money + QuestConstants.SKY_NOTEBOOK.STEP_REWARDS[step].money,
			experience: total.experience + QuestConstants.SKY_NOTEBOOK.STEP_REWARDS[step].experience
		}), {
			money: 0, experience: 0
		});
	if (stepsAfter === steps.length) {
		reward.badge = Badge.SKY_OBSERVER;
	}
	const given = await giveSkyRewardUnderLock(player, response, reward);
	response.push(makePacket(QuestUpdatedPacket, {
		keycloakId: player.keycloakId,
		quest: {
			questId: QUEST_IDS.SKY_NOTEBOOK,
			stepsDone: stepsAfter
		},
		update: getUpdateKind(stepsBefore, stepsAfter)
	}));
	return given;
}
