import {
	describe, expect, it
} from "vitest";
import { existsSync } from "fs";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { PotionDataController } from "../../../src/data/Potion";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";
import { CampaignData } from "../../../src/data/Campaign";
import {
	OnboardingConstants, ONBOARDING_MISSIONS
} from "../../../../Lib/src/constants/OnboardingConstants";
import {
	currentOnboardingMission, hiddenSmallEvents, isOnboarding, teachingSmallEvent
} from "../../../src/core/onboarding/OnboardingSmallEvents";
import { PlayerMissionsInfo } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import { hidesTokenOffer } from "../../../src/core/onboarding/OnboardingTokens";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import Player from "../../../src/core/database/game/models/Player";
import { QuestConstants } from "../../../../Lib/src/constants/QuestConstants";

const {
	CASTLE_ENTRANCE, RECEPTION_ROOM, ROAD_TO_THE_KING_CASTLE, CLAIRE_DE_VILLE
} = MapConstants.LOCATIONS_IDS;

function travelling(startMap: number | null, endMap: number | null): Player {
	return {
		getPreviousMapId: (): number | null => startMap,
		getDestinationId: (): number | null => endMap
	} as Player;
}

function atPosition(campaignProgression: number): PlayerMissionsInfo {
	return { campaignProgression } as PlayerMissionsInfo;
}

function carrying(potionId: number): PlayerActiveObjects {
	return { potion: { item: PotionDataController.instance.getById(potionId) } } as PlayerActiveObjects;
}

function positionOf(missionId: string): number {
	return CampaignData.getMissions().findIndex(mission => mission.missionId === missionId) + 1;
}

describe("onboarding", () => {
	it("follows the first campaign missions, in their order", () => {
		expect(CampaignData.getMissions().slice(0, ONBOARDING_MISSIONS.length).map(mission => mission.missionId)).toEqual([...ONBOARDING_MISSIONS]);
		expect(OnboardingConstants.CAMPAIGN_LENGTH).toBe(ONBOARDING_MISSIONS.length);
	});

	it("hands a newcomer the first tokens before the spending mission and rewards later campaign missions too", () => {
		expect(PlayersConstants.PLAYER_DEFAULT_VALUES.TOKENS).toBe(0);
		const [first, ...others] = CampaignData.getMissions();
		expect(first).toMatchObject({ missionId: "commandMission", tokensToWin: 4 });
		expect(others.every(mission => (mission.tokensToWin ?? 0) >= 3)).toBe(true);
		expect(currentOnboardingMission(atPosition(2))).toBe("spendTokens");
	});

	it("never leads a newcomer to the token merchant in the king's castle, only to tokens they can spend", () => {
		const inCastle = travelling(CASTLE_ENTRANCE, RECEPTION_ROOM);
		expect(hidesTokenOffer(inCastle, false)).toBe(true);
		expect(hidesTokenOffer(inCastle, true)).toBe(false);
		expect(hidesTokenOffer(travelling(ROAD_TO_THE_KING_CASTLE, CASTLE_ENTRANCE), false)).toBe(true);
		expect(hidesTokenOffer(travelling(RECEPTION_ROOM, CLAIRE_DE_VILLE), false)).toBe(false);
		expect(hidesTokenOffer(travelling(null, null), false)).toBe(false);
		// The guests of the winter feast ride straight to the reception room, past the gates
		expect(hidesTokenOffer(travelling(ROAD_TO_THE_KING_CASTLE, RECEPTION_ROOM), false)).toBe(false);
	});

	it("is over once the class is chosen, and for a completed campaign", () => {
		expect(isOnboarding(atPosition(1))).toBe(true);
		expect(isOnboarding(atPosition(OnboardingConstants.CAMPAIGN_LENGTH + 1))).toBe(false);
		expect(currentOnboardingMission(atPosition(1))).toBe("commandMission");
		expect(currentOnboardingMission(atPosition(OnboardingConstants.CAMPAIGN_LENGTH))).toBe("chooseClass");
		expect(currentOnboardingMission(atPosition(OnboardingConstants.CAMPAIGN_LENGTH + 1))).toBeNull();
		expect(currentOnboardingMission(atPosition(0))).toBeNull();
	});

	it("puts an item on the road of a newcomer who must find one", () => {
		expect(teachingSmallEvent(atPosition(positionOf("findOrBuyItem")), carrying(0))).toBe("findItem");
	});

	it("hands a potion over only to a newcomer who has none to drink", () => {
		const drinking = atPosition(positionOf("drinkPotion"));
		expect(teachingSmallEvent(drinking, carrying(0))).toBe("findPotion");
		const drinkable = PotionDataController.instance.getAllValues().filter(potion => potion.nature === ItemNature.HEALTH);
		expect(drinkable.map(({ id }) => teachingSmallEvent(drinking, carrying(id)))).toEqual(drinkable.map(() => null));
	});

	it("does not leave a newcomer stuck with a potion they cannot drink", () => {
		const undrinkable = PotionDataController.instance.getAllValues().filter(potion => potion.isFightPotion() || potion.isRemedy());
		expect(undrinkable.length).toBeGreaterThan(0);
		for (const { id } of undrinkable) {
			expect(teachingSmallEvent(atPosition(positionOf("drinkPotion")), carrying(id))).toBe("findPotion");
		}
	});

	it("leaves the road to chance on missions no stop teaches", () => {
		expect(teachingSmallEvent(atPosition(positionOf("visitCityNpc")), carrying(0))).toBeNull();
		expect(teachingSmallEvent(atPosition(OnboardingConstants.CAMPAIGN_LENGTH + 1), carrying(0))).toBeNull();
	});

	it("keeps small events about closed parts of the game away from newcomers only", () => {
		const onTheRoads = { nextEvent: null } as Player;
		expect(hiddenSmallEvents(onTheRoads, atPosition(4))).toEqual(OnboardingConstants.HIDDEN_SMALL_EVENTS);
		expect(hiddenSmallEvents(onTheRoads, atPosition(4))).toContain("bigBad");
		expect(hiddenSmallEvents(onTheRoads, atPosition(OnboardingConstants.CAMPAIGN_LENGTH + 1))).toEqual([]);
	});

	it("keeps Sir Rowan off the roads of a newcomer until they deliver him the sealed letter in Boug-Coton", () => {
		const {
			ROWAN_EVENT_ID, ROWAN_SMALL_EVENT
		} = QuestConstants.SEALED_LETTER;
		const carryingTheLetter = { nextEvent: ROWAN_EVENT_ID } as Player;
		expect(hiddenSmallEvents(carryingTheLetter, atPosition(3))).toContain(ROWAN_SMALL_EVENT);
		expect(hiddenSmallEvents({ nextEvent: null } as Player, atPosition(4))).not.toContain(ROWAN_SMALL_EVENT);
	});

	it("never offers to go elsewhere to a player awaited by an event at their destination", () => {
		const position = atPosition(OnboardingConstants.CAMPAIGN_LENGTH + 1);
		expect(hiddenSmallEvents({ nextEvent: 65 } as Player, position)).toEqual(["cart", "goToPVEIsland"]);
		expect(hiddenSmallEvents({ nextEvent: null } as Player, position)).toEqual([]);
	});

	it("only names small events that exist", () => {
		const keys = [...SmallEventConstants.LEAVING_THE_ROAD, ...OnboardingConstants.HIDDEN_SMALL_EVENTS, ...Object.values(OnboardingConstants.TEACHING_SMALL_EVENTS)];
		for (const key of keys) {
			expect(existsSync(`resources/smallEvents/${key}.json`), key).toBe(true);
		}
	});
});
