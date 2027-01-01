import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/report/ReportTravelService", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/report/ReportTravelService")>(),
	buildTravelSummary: vi.fn()
}));

import { buildPlayer } from "../database/models/PlayerRowFixture";
import {
	activityEndingIn, CITY_ID, citySnapshot, linkTo, mapOfCity, stayingIn
} from "./ReportViewFixture";
import {
	buildCityView, buildReportView, getReportCity
} from "../../../src/core/report/ReportViewService";
import { buildTravelSummary } from "../../../src/core/report/ReportTravelService";
import {
	ReactionCollectorCityData, ReactionCollectorDoctorReaction, ReactionCollectorExitCityReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { ReactionCollectorRefuseReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { CommandReportTravelSummaryRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { CityDataController } from "../../../src/data/City";
import { Effect } from "../../../../Lib/src/types/Effect";

const HOUR_MS = 3_600_000;

function actionId(data: ReactionCollectorCityData, reactionType: string): string | undefined {
	return buildCityView(data).actions.find(action => action.reaction.type === reactionType)?.id;
}

describe("the city of the report", () => {
	it("is the one the player stays in", () => {
		expect(getReportCity(buildPlayer(stayingIn(CITY_ID)), new Date())?.id).toBe(CITY_ID);
	});

	it("is closed to a player at its gates, or asleep in it, and open again once awake", () => {
		const atTheGates = buildPlayer({
			...stayingIn(CITY_ID), insideCity: false
		});
		const asleep = buildPlayer({
			...stayingIn(CITY_ID), ...activityEndingIn(Effect.SLEEPING.id, 1)
		});

		expect(getReportCity(atTheGates, new Date())).toBeUndefined();
		expect(getReportCity(asleep, new Date())).toBeUndefined();
		expect(getReportCity(asleep, new Date(Date.now() + 2 * HOUR_MS))?.id).toBe(CITY_ID);
	});

	it("does not exist where the map holds none", () => {
		const road = MapLinkDataController.instance.getAll().find(link => !CityDataController.instance.getCityByMapId(link.endMap))!;

		expect(getReportCity(buildPlayer({
			...stayingIn(CITY_ID), mapLinkId: road.id
		}), new Date())).toBeUndefined();
		expect(getReportCity(buildPlayer({
			...stayingIn(CITY_ID), mapLinkId: -1
		}), new Date())).toBeUndefined();
	});
});

describe("the actions of a city", () => {
	it("offers the exit but not the refusal, which only closes a Discord menu, each with its own id", () => {
		const { actions } = buildCityView(citySnapshot());
		const types = actions.map(action => action.reaction.type);

		expect(types).toContain(ReactionCollectorExitCityReaction.name);
		expect(types).not.toContain(ReactionCollectorRefuseReaction.name);
		expect(new Set(actions.map(action => action.id)).size).toBe(actions.length);
	});

	it("keeps its ids while only the state of the player changes", () => {
		const healed = citySnapshot({
			health: {
				current: 100, max: 100
			}
		});

		expect(actionId(healed, ReactionCollectorDoctorReaction.name)).toBe(actionId(citySnapshot(), ReactionCollectorDoctorReaction.name));
	});

	it.each([
		["the price of an offer", { doctorPrice: 101 }],
		["the city", { mapLocationId: mapOfCity(CITY_ID) + 1 }]
	])("changes its ids with %s: what was shown is not what would be done", (_what, change) => {
		expect(actionId(citySnapshot(change), ReactionCollectorDoctorReaction.name))
			.not.toBe(actionId(citySnapshot(), ReactionCollectorDoctorReaction.name));
	});
});

describe("whether a report is ready", () => {
	const now = Date.now();
	let nextStopTime: number;

	/** Half an hour on the road: the travel lasts longer, only a small event can be ready */
	const travelling = {
		insideCity: false,
		mapLinkId: linkTo(mapOfCity(CITY_ID)),
		startTravelDate: new Date(now - HOUR_MS / 2),
		effectEndDate: new Date(0),
		effectDuration: 0
	};

	beforeEach(() => {
		nextStopTime = now + HOUR_MS;
		vi.mocked(buildTravelSummary).mockReset()
			.mockImplementation((_player, _date, effect) => Promise.resolve({
				effect: effect ?? undefined, nextStopTime
			} as CommandReportTravelSummaryRes));
	});

	it("is ready for a player who has not started, with no travel to tell", async () => {
		const view = await buildReportView(buildPlayer({ effectId: Effect.NOT_STARTED.id }), new Date(now));

		expect({ ...view }).toEqual({ reportReady: true });
		expect(buildTravelSummary).not.toHaveBeenCalled();
	});

	it("waits for the next stop of the travel", async () => {
		const player = buildPlayer(travelling);
		expect((await buildReportView(player, new Date(now))).reportReady).toBe(false);

		nextStopTime = now;
		expect((await buildReportView(player, new Date(now))).reportReady).toBe(true);
	});

	it("is ready at the end of the travel, and for a player who has nowhere to go", async () => {
		const arrived = buildPlayer({
			...travelling, startTravelDate: new Date(now - 48 * HOUR_MS)
		});
		const still = buildPlayer({
			...travelling, startTravelDate: new Date(0)
		});

		expect((await buildReportView(arrived, new Date(now))).reportReady).toBe(true);
		expect((await buildReportView(still, new Date(now))).reportReady).toBe(true);
	});

	it("is never ready in a city, whose menu is shown instead", async () => {
		nextStopTime = now;

		expect((await buildReportView(buildPlayer(stayingIn(CITY_ID)), new Date(now))).reportReady).toBe(false);
	});

	it("tells the activity while it lasts, and no more once its time is over", async () => {
		const occupied = buildPlayer({
			...travelling, ...activityEndingIn(Effect.OCCUPIED.id, 1)
		});

		expect((await buildReportView(occupied, new Date(now))).travel?.effect).toBe(Effect.OCCUPIED.id);
		expect((await buildReportView(occupied, new Date(now + 2 * HOUR_MS))).travel?.effect).toBeUndefined();
	});
});
