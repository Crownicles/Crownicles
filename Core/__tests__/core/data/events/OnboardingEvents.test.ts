import {
	describe, expect, it
} from "vitest";
import gatesEvent from "../../../../resources/events/61.json";
import receptionEvent from "../../../../resources/events/60.json";
import rowanEvent from "../../../../resources/events/95.json";
import guideEvent from "../../../../resources/events/96.json";
import firstRoad from "../../../../resources/mapLinks/75.json";
import roadToBougCoton from "../../../../resources/mapLinks/78.json";
import { Constants } from "../../../../../Lib/src/constants/Constants";
import { MapConstants } from "../../../../../Lib/src/constants/MapConstants";
import {
	QUEST_IDS, QuestConstants
} from "../../../../../Lib/src/constants/QuestConstants";
import { minutesToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";

type Outcome = Record<string, unknown>;

type EventData = {
	possibilities: Record<string, { outcomes: Record<string, Outcome> }>;
	triggers: Record<string, unknown>[];
};

function outcomesOf(event: EventData): Outcome[] {
	return Object.values(event.possibilities).flatMap(possibility => Object.values(possibility.outcomes));
}

const LOSSES = [
	"health",
	"effect",
	"lostTime"
];

describe("tutorial events", () => {
	it("keeps the gates and the reception room where a newcomer starts", () => {
		expect(gatesEvent.triggers).toEqual([{ mapId: MapConstants.LOCATIONS_IDS.CASTLE_ENTRANCE }]);
		expect(receptionEvent.triggers).toEqual([{ mapId: MapConstants.LOCATIONS_IDS.RECEPTION_ROOM }]);
	});

	it("crosses the first road in real time, reached at once with a single token", () => {
		expect(firstRoad).toMatchObject({
			startMap: MapConstants.LOCATIONS_IDS.CASTLE_ENTRANCE, endMap: MapConstants.LOCATIONS_IDS.RECEPTION_ROOM
		});
		expect(firstRoad.tripDuration).toBeGreaterThan(0);
		expect(minutesToMilliseconds(firstRoad.tripDuration)).toBeLessThan(Constants.REPORT.TIME_BETWEEN_MINI_EVENTS);
	});

	it("sends every newcomer from the reception room to Sir Rowan in Boug-Coton, the village next to the castle, with the starting purse", () => {
		expect(roadToBougCoton).toMatchObject({
			startMap: MapConstants.LOCATIONS_IDS.RECEPTION_ROOM, endMap: MapConstants.LOCATIONS_IDS.BOUG_COTON
		});
		for (const outcome of outcomesOf(receptionEvent as EventData)) {
			expect(outcome).toMatchObject({
				money: 1500, tokens: 15, mapLink: 78, nextEvent: QuestConstants.SEALED_LETTER.ROWAN_EVENT_ID
			});
		}
	});

	it("only plays the event of Sir Rowan after the reception room", () => {
		expect(rowanEvent.triggers).toEqual([]);
	});

	it("never hurts, delays or alters a newcomer", () => {
		for (const event of [gatesEvent, receptionEvent, rowanEvent] as EventData[]) {
			for (const outcome of outcomesOf(event)) {
				for (const loss of LOSSES) {
					expect(outcome[loss], loss).toBeUndefined();
				}
				expect((outcome.money as number | undefined) ?? 0).toBeGreaterThanOrEqual(0);
			}
		}
	});

	it("reveals the student of Sir Rowan once, after the other steps of the sealed letter quest", () => {
		const stepsBefore = QuestConstants.STEPS[QUEST_IDS.SEALED_LETTER].length - 1;
		expect(guideEvent.triggers).toEqual([
			expect.objectContaining({
				questSteps: {
					questId: QUEST_IDS.SEALED_LETTER, min: stepsBefore, max: stepsBefore
				}
			})
		]);
		expect(QuestConstants.SEALED_LETTER.GUIDE_EVENT_ID).toBe(96);
	});
});
