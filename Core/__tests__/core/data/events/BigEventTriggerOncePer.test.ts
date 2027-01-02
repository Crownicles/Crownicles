import {
	expect, it, vi
} from "vitest";
import { verifyTrigger } from "../../../../src/data/events/BigEventTrigger";
import { LogsReadRequests } from "../../../../src/core/database/logs/LogsReadRequests";
import type { BigEvent } from "../../../../src/data/BigEvent";
import type Player from "../../../../src/core/database/game/models/Player";

const bigEvent = { id: 1 } as BigEvent;
const player = { level: 30 } as Player;

it.each([
	["2026-10-31", "2026-11-01", false],
	["2026-12-31", "2027-01-01", false],
	["2026-11-01", "2026-11-02", true]
] as const)("resets weekly events on Monday only (%s to %s)", async (last, now, allowed) => {
	vi.useFakeTimers({ toFake: ["Date"] });
	const previous = vi.spyOn(LogsReadRequests, "getLastEventDate").mockResolvedValue(new Date(`${last}T12:00:00`));
	try {
		vi.setSystemTime(new Date(`${now}T00:00:00`));
		expect(await verifyTrigger(bigEvent, { oncePer: "week" }, 1, player)).toBe(allowed);
	}
	finally {
		previous.mockRestore();
		vi.useRealTimers();
	}
});
