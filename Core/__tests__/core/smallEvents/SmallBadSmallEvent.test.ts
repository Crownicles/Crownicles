import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/smallBad";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { Effect } from "../../../../Lib/src/types/Effect";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	SmallEventBadIssue, SmallEventSmallBadPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import {
	createTestPlayer, packetOf, runSmallEvent, useSmallEventHarness
} from "./SmallEventHarness";

async function delayAt(campaignProgression: number): Promise<SmallEventSmallBadPacket> {
	vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({ campaignProgression } as PlayerMissionsInfo);
	const run = await runSmallEvent(smallEventFuncs, createTestPlayer());
	return packetOf(run.response, SmallEventSmallBadPacket);
}

describe("small bad small event", () => {
	useSmallEventHarness();

	beforeEach(() => {
		vi.spyOn(TravelTime, "applyEffect").mockResolvedValue(undefined);
		vi.spyOn(RandomUtils.crowniclesRandom, "pick").mockReturnValue(SmallEventBadIssue.TIME as never);
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);
	});

	it("puts a player who learnt the game to sleep when the delay is a nap", async () => {
		const packet = await delayAt(OnboardingConstants.CAMPAIGN_LENGTH + 1);
		expect(packet.effectId).toBe(Effect.SLEEPING.id);
		expect(TravelTime.applyEffect).toHaveBeenCalledWith(expect.anything(), Effect.SLEEPING, packet.amount, expect.any(Date), expect.anything());
	});

	it("only occupies a newcomer, whose delay tokens can shorten", async () => {
		const packet = await delayAt(1);
		expect(packet.effectId).toBe(Effect.OCCUPIED.id);
		expect(TravelTime.applyEffect).toHaveBeenCalledWith(expect.anything(), Effect.OCCUPIED, packet.amount, expect.any(Date), expect.anything());
	});
});
