import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/smallBad";
import { smallEventFuncs as bigBad } from "../../../src/core/smallEvents/bigBad";
import { SmallEventBigBadKind } from "../../../../Lib/src/types/SmallEventBigBadKind";
import { SmallEventBigBadPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket";
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { setupPlayerRowHarness } from "../database/models/PlayerRowFixture";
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

describe("damage in the small event journal", () => {
	useSmallEventHarness();
	const harness = setupPlayerRowHarness();

	it.each([
		[Effect.HURT, 26],
		[Effect.NO_EFFECT, 17]
	])("reports a single loss matching the player's health with %s", async (effect, loss) => {
		harness.row = {
			...harness.row,
			health: 50,
			affectionId: effect.id,
			affectionEndDate: new Date(Date.now() + 60_000)
		};
		vi.spyOn(RandomUtils.crowniclesRandom, "integer").mockReturnValue(SmallEventBigBadKind.LIFE_LOSS);
		vi.spyOn(RandomUtils, "rangedInt").mockReturnValue(17);

		const { response } = await runSmallEvent(bigBad, harness.caller());

		expect(harness.row.health).toBe(50 - loss);
		const packet = packetOf(response, SmallEventBigBadPacket);
		expect(packet.lifeLost).toBe(loss);
		expect(packet.extraDamage).toEqual(effect === Effect.HURT ? { affectionId: effect.id, amount: 9 } : undefined);
		expect(response.some(packet => packet instanceof PlayerHealthAffectedPacket)).toBe(false);
	});

	it("limits the loss in the queued story to the remaining HP", async () => {
		const player = createTestPlayer({ health: 2 });
		vi.spyOn(RandomUtils.crowniclesRandom, "pick").mockReturnValue(SmallEventBadIssue.HEALTH);
		vi.spyOn(RandomUtils, "rangedInt").mockReturnValue(5);

		const { response } = await runSmallEvent(smallEventFuncs, player);

		expect(player.health).toBe(0);
		expect(packetOf(response, SmallEventSmallBadPacket).amount).toBe(2);
	});
});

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
		expect(TravelTime.applyEffect).toHaveBeenCalledWith(expect.anything(), Effect.SLEEPING, packet.amount, expect.anything());
	});

	it("only occupies a newcomer, whose delay tokens can shorten", async () => {
		const packet = await delayAt(1);
		expect(packet.effectId).toBe(Effect.OCCUPIED.id);
		expect(TravelTime.applyEffect).toHaveBeenCalledWith(expect.anything(), Effect.OCCUPIED, packet.amount, expect.anything());
	});
});
