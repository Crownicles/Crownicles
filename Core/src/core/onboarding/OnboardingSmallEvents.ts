import { PlayerMissionsInfo } from "../database/game/models/PlayerMissionsInfo";
import Player from "../database/game/models/Player";
import { QuestConstants } from "../../../../Lib/src/constants/QuestConstants";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { CampaignData } from "../../data/Campaign";
import {
	OnboardingConstants, OnboardingMissionId
} from "../../../../Lib/src/constants/OnboardingConstants";

/** The onboarding mission the player is on, or null once the first campaign missions are done. */
export function currentOnboardingMission(missionInfo: PlayerMissionsInfo): OnboardingMissionId | null {
	const progression = missionInfo.campaignProgression;
	if (progression < 1 || progression > OnboardingConstants.CAMPAIGN_LENGTH) {
		return null;
	}
	return CampaignData.getMissions()[progression - 1].missionId as OnboardingMissionId;
}

/**
 * Whether the player holds nothing that /drink accepts at any time: neither a fight potion, which a newcomer can neither
 * use nor sell yet, nor a remedy, which needs an affection to cure
 */
function hasNothingToDrink({ potion: { item } }: PlayerActiveObjects): boolean {
	return item.id === 0 || item.isFightPotion() || item.isRemedy();
}

/** A teaching stop is useless when the player already holds what it would hand over. */
const STILL_NEEDED: Partial<Record<OnboardingMissionId, (objects: PlayerActiveObjects) => boolean>> = {
	drinkPotion: hasNothingToDrink
};

/** The small event that teaches the current onboarding mission, if the player still needs it. */
export function teachingSmallEvent(missionInfo: PlayerMissionsInfo, objects: PlayerActiveObjects): string | null {
	const mission = currentOnboardingMission(missionInfo);
	if (!mission) {
		return null;
	}
	const key = OnboardingConstants.TEACHING_SMALL_EVENTS[mission];
	if (!key || STILL_NEEDED[mission]?.(objects) === false) {
		return null;
	}
	return key;
}

/**
 * Small events kept off the road of the player: the later mechanics during the onboarding, and Sir Rowan while the newcomer
 * carries the sealed letter to him in Boug-Coton, so that the quest opens there and is not announced twice. A player
 * awaited by an event at their destination is not offered to go elsewhere: the event would play in the wrong place
 */
export function hiddenSmallEvents(player: Player, missionInfo: PlayerMissionsInfo): readonly string[] {
	const hidden = currentOnboardingMission(missionInfo) ? OnboardingConstants.HIDDEN_SMALL_EVENTS : [];
	const {
		ROWAN_EVENT_ID, ROWAN_SMALL_EVENT
	} = QuestConstants.SEALED_LETTER;
	return [
		...hidden,
		...player.nextEvent ? SmallEventConstants.LEAVING_THE_ROAD : [],
		...player.nextEvent === ROWAN_EVENT_ID ? [ROWAN_SMALL_EVENT] : []
	];
}

/** Whether the player is still on one of the first campaign missions, which teach the game. */
export function isOnboarding(missionInfo: PlayerMissionsInfo): boolean {
	return currentOnboardingMission(missionInfo) !== null;
}
