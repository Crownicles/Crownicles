import {
	afterEach, describe, expect, it, vi
} from "vitest";
import {
	BigEvent, BigEventDataController
} from "../../src/data/BigEvent";
import { PossibilityOutcome } from "../../src/data/events/PossibilityOutcome";
import { LogsReadRequests } from "../../src/core/database/logs/LogsReadRequests";
import Player from "../../src/core/database/game/models/Player";
import { EventTraces } from "../../src/data/events/EventTraces";

const player = { keycloakId: "explorer" } as Player;

function eventWith(outcomes: Record<string, PossibilityOutcome>, id = 20): BigEvent {
	const event = new BigEvent();
	Object.assign(event, {
		id,
		possibilities: {
			skip: { outcomes },
			end: { outcomes: { 0: {} } }
		}
	});
	return event;
}

const guardEvent = eventWith({
	0: { karma: -2 },
	3: {
		money: 120, introVariant: "newRecruit"
	}
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("BigEvent.getIntroVariant", () => {
	it("shows the variant logged with the outcome the player got the last time", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventIntroVariant").mockResolvedValue("newRecruit");

		await expect(guardEvent.getIntroVariant(player)).resolves.toBe("newRecruit");
		expect(LogsReadRequests.getLastEventIntroVariant).toHaveBeenCalledWith("explorer", 20);
	});

	it("keeps the usual intro when the last outcome of the event left no variant", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventIntroVariant").mockResolvedValue(null);

		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();
	});

	it("keeps the usual intro when the logged variant was removed from the event since", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventIntroVariant").mockResolvedValue("formerVariant");

		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();
	});

	it("never reads the logs for an event no outcome of which leaves a variant", async () => {
		const loggedVariant = vi.spyOn(LogsReadRequests, "getLastEventIntroVariant");

		await expect(eventWith({ 0: { karma: -2 } }).getIntroVariant(player)).resolves.toBeUndefined();
		expect(loggedVariant).not.toHaveBeenCalled();
	});
});

describe("BigEvent.getTraces", () => {
	const amulet = { eventId: 28, introVariant: "amulet" };
	const amuletEvent = eventWith({
		0: {},
		7: { introVariant: "amulet" }
	}, 28);
	const readerEvent = eventWith({
		0: { requirements: { excludedTraces: [amulet] } },
		1: { requirements: { traces: [amulet] }, money: 50 }
	}, 43);

	function logTraces(traces: Record<number, string | null>): void {
		vi.spyOn(LogsReadRequests, "getLastEventIntroVariant").mockImplementation((_keycloakId, eventId) => Promise.resolve(traces[eventId] ?? null));
	}

	function knowEvents(...events: BigEvent[]): void {
		vi.spyOn(BigEventDataController.instance, "getById").mockImplementation(id => events.find(event => event.id === id));
	}

	it("reads the trace of each other event the outcomes ask for, as that event keeps it", async () => {
		knowEvents(amuletEvent);
		logTraces({ 28: "amulet" });

		const traces = await readerEvent.getTraces(player);

		expect(traces.carries(amulet)).toBe(true);
		expect(traces.shownIntroVariant).toBeUndefined();
		expect(LogsReadRequests.getLastEventIntroVariant).toHaveBeenCalledWith("explorer", 28);
		expect(LogsReadRequests.getLastEventIntroVariant).not.toHaveBeenCalledWith("explorer", 43);
	});

	it("reads the trace of an event excluded by an outcome too", async () => {
		knowEvents(amuletEvent);
		logTraces({ 28: "amulet" });

		const excludingOnly = eventWith({ 0: { requirements: { excludedTraces: [amulet] } } }, 43);

		await expect(excludingOnly.getTraces(player)).resolves.toSatisfy(traces => traces.carries(amulet));
	});

	it("carries no trace of an event once its own event removed it", async () => {
		knowEvents(amuletEvent);
		logTraces({ 28: null });

		await expect(readerEvent.getTraces(player)).resolves.toSatisfy(traces => !traces.carries(amulet));
	});

	it("ignores a variant the other event no longer leaves, and an event that no longer exists", async () => {
		logTraces({ 28: "amulet" });

		knowEvents(eventWith({ 0: {} }, 28));
		await expect(readerEvent.getTraces(player)).resolves.toSatisfy(traces => !traces.carries(amulet));

		knowEvents();
		await expect(readerEvent.getTraces(player)).resolves.toSatisfy(traces => !traces.carries(amulet));
	});

	it("keeps the trace of the event itself as the one its intro shows", async () => {
		knowEvents();
		logTraces({ 20: "newRecruit" });

		const traces = await guardEvent.getTraces(player);

		expect(traces.shownIntroVariant).toBe("newRecruit");
		expect(traces.carries({ eventId: 20, introVariant: "newRecruit" })).toBe(false);
	});

	it("never reads the logs for an event without trace that reads none", async () => {
		const loggedVariant = vi.spyOn(LogsReadRequests, "getLastEventIntroVariant");

		await expect(eventWith({ 0: { karma: -2 } }).getTraces(player)).resolves.toEqual(new EventTraces());
		expect(loggedVariant).not.toHaveBeenCalled();
	});
});
