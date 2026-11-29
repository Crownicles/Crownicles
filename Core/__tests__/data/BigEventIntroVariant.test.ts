import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { BigEvent } from "../../src/data/BigEvent";
import { PossibilityOutcome } from "../../src/data/events/PossibilityOutcome";
import { LogsReadRequests } from "../../src/core/database/logs/LogsReadRequests";
import Player from "../../src/core/database/game/models/Player";

const player = { keycloakId: "explorer" } as Player;

function eventWith(outcomes: Record<string, PossibilityOutcome>): BigEvent {
	const event = new BigEvent();
	Object.assign(event, {
		id: 20,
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
