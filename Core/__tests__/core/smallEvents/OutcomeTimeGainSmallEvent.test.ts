import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/outcomeTimeGain";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { BigEventDataController } from "../../../src/data/BigEvent";
import { SmallEventOutcomeTimeGainPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventOutcomeTimeGainPacket";
import { SmallEventDoNothingPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";

const MINUTE = 60_000;

type Traveller = { pendingTimeGain: string | null };

async function execute(player: Traveller): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await smallEventFuncs.executeSmallEvent(player as never, { response } as never);
	return response;
}

function arrivingIn(minutes: number): void {
	vi.spyOn(TravelTime, "getTravelDataSimplified").mockReturnValue({ travelEndTime: Date.now() + minutes * MINUTE } as never);
}

describe("the time gain of a big event outcome, told at the first report of the trip it started", () => {
	let timeTravel: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		timeTravel = vi.spyOn(TravelTime, "timeTravel").mockResolvedValue(undefined);
		arrivingIn(200);

		// Event 23: the troupe of actors gives the player a lift (help.10), not the other outcomes
		vi.spyOn(BigEventDataController.instance, "getById").mockImplementation(eventId => (eventId === 23
			? { getOutcome: (possibilityId: string, outcomeId: string) => (possibilityId === "help" && outcomeId === "10" ? { timeGain: 60 } : {}) }
			: undefined) as never);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("is never drawn at random", async () => {
		expect(await smallEventFuncs.canBeExecuted({ pendingTimeGain: "23.help.10" } as never, {} as never)).toBe(false);
	});

	it("moves the player forward by the time the outcome gained, only once", async () => {
		const player = { pendingTimeGain: "23.help.10" };

		const response = await execute(player);

		expect(timeTravel).toHaveBeenCalledWith(player, 60, NumberChangeReason.SMALL_EVENT);
		expect(response).toHaveLength(1);
		expect(response[0]).toBeInstanceOf(SmallEventOutcomeTimeGainPacket);
		expect(response[0]).toMatchObject({
			amount: 60, eventId: 23, possibilityId: "help", outcomeId: "10"
		});
		expect(player.pendingTimeGain).toBeNull();
	});

	it("never takes the player past their destination", async () => {
		arrivingIn(25);

		const response = await execute({ pendingTimeGain: "23.help.10" });

		expect(timeTravel).toHaveBeenCalledWith(expect.anything(), 25, NumberChangeReason.SMALL_EVENT);
		expect(response[0]).toMatchObject({ amount: 25 });
	});

	it.each(["23.help.9", "99.help.10", "23.help", "not a key"])("does nothing when %s no longer gains time", async key => {
		const player = { pendingTimeGain: key };

		const response = await execute(player);

		expect(timeTravel).not.toHaveBeenCalled();
		expect(response.some(packet => packet instanceof SmallEventDoNothingPacket)).toBe(true);
		expect(player.pendingTimeGain).toBeNull();
	});
});
