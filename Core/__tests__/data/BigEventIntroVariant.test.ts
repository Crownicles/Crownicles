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
	it("shows the variant left by the outcome the player got the last time", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventOutcome").mockResolvedValue({
			possibilityName: "skip", outcomeId: "3"
		});

		await expect(guardEvent.getIntroVariant(player)).resolves.toBe("newRecruit");
		expect(LogsReadRequests.getLastEventOutcome).toHaveBeenCalledWith("explorer", 20);
	});

	it("keeps the usual intro once another outcome of the event replaced it", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventOutcome").mockResolvedValue({
			possibilityName: "skip", outcomeId: "0"
		});

		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();
	});

	it("keeps the usual intro for a player who never got the event", async () => {
		vi.spyOn(LogsReadRequests, "getLastEventOutcome").mockResolvedValue(null);

		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();
	});

	it("keeps the usual intro when the logged outcome no longer exists in the event", async () => {
		const lastOutcome = vi.spyOn(LogsReadRequests, "getLastEventOutcome");

		lastOutcome.mockResolvedValue({
			possibilityName: "bribe", outcomeId: "3"
		});
		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();

		lastOutcome.mockResolvedValue({
			possibilityName: "skip", outcomeId: "9"
		});
		await expect(guardEvent.getIntroVariant(player)).resolves.toBeUndefined();
	});

	it("never reads the logs for an event no outcome of which leaves a variant", async () => {
		const lastOutcome = vi.spyOn(LogsReadRequests, "getLastEventOutcome");

		await expect(eventWith({ 0: { karma: -2 } }).getIntroVariant(player)).resolves.toBeUndefined();
		expect(lastOutcome).not.toHaveBeenCalled();
	});
});
