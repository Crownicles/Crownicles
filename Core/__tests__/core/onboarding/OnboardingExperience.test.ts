import {
	describe, expect, it
} from "vitest";
import { CampaignData } from "../../../src/data/Campaign";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import Player from "../../../src/core/database/game/models/Player";
import { reportExperience } from "../../../src/core/onboarding/OnboardingExperience";
import winterFeastInvitation from "../../../resources/events/64.json";
import startLink from "../../../resources/mapLinks/83.json";
import firstRoad from "../../../resources/mapLinks/75.json";
import feastRoad from "../../../resources/mapLinks/84.json";

const CAP = OnboardingConstants.KING_CASTLE_MAX_REPORT_EXPERIENCE;
const {
	CASTLE_ENTRANCE, RECEPTION_ROOM, ROAD_TO_THE_KING_CASTLE, CLAIRE_DE_VILLE
} = MapConstants.LOCATIONS_IDS;

function onLink(link: { startMap: number; endMap: number } | null): Player {
	return {
		getPreviousMapId: (): number | null => link?.startMap ?? null,
		getDestinationId: (): number | null => link?.endMap ?? null
	} as Player;
}

describe("experience at the start of the adventure", () => {
	it("gives only a hint of experience from reports on the newcomer's way through the castle gates", () => {
		expect(startLink).toEqual(expect.objectContaining({ startMap: ROAD_TO_THE_KING_CASTLE, endMap: CASTLE_ENTRANCE }));
		expect(firstRoad).toEqual(expect.objectContaining({ startMap: CASTLE_ENTRANCE, endMap: RECEPTION_ROOM }));
		expect(Constants.BEGINNING.START_MAP_LINK).toBe(83);
		for (const newcomer of [onLink(startLink), onLink(firstRoad)]) {
			expect(reportExperience(newcomer, 287)).toBe(CAP);
			expect(reportExperience(newcomer, 8)).toBe(8);
		}
	});

	it("gives full experience from the road to a first city on", () => {
		expect(reportExperience(onLink({ startMap: RECEPTION_ROOM, endMap: CLAIRE_DE_VILLE }), 287)).toBe(287);
		expect(reportExperience(onLink(null), 287)).toBe(287);
	});

	it("gives full experience to the guests of the winter feast, who ride straight to the reception room", () => {
		expect(winterFeastInvitation.possibilities.accept.outcomes["0"].mapLink).toBe(84);
		expect(feastRoad).toEqual(expect.objectContaining({ startMap: ROAD_TO_THE_KING_CASTLE, endMap: RECEPTION_ROOM }));
		expect(reportExperience(onLink(feastRoad), 1500)).toBe(1500);
	});

	it("rewards the missions before the class choice with little experience", () => {
		const beforeClassChoice = CampaignData.getMissions().slice(0, OnboardingConstants.CAMPAIGN_LENGTH - 1);
		expect(beforeClassChoice.every(mission => mission.xpToWin <= CAP)).toBe(true);
	});
});
