import {
	describe, expect, it
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/reputation";
import { Maps } from "../../../src/core/maps/Maps";
import { SmallEventReputationPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";
import { KARMA_TIERS } from "../../../../Lib/src/constants/KarmaConstants";
import {
	createTestPlayer, packetOf, runSmallEvent, useSmallEventHarness
} from "./SmallEventHarness";

describe("reputation small event", () => {
	useSmallEventHarness();

	it("only happens on the continent", () => {
		expect(smallEventFuncs.canBeExecuted).toBe(Maps.isOnContinent);
	});

	it.each([
		[100, KARMA_TIERS.LEGENDARY],
		[80, KARMA_TIERS.BELOVED],
		[50, KARMA_TIERS.WELL_KNOWN],
		[10, KARMA_TIERS.WELL_REGARDED],
		[0, KARMA_TIERS.UNKNOWN],
		[-10, KARMA_TIERS.DISTRUSTED],
		[-30, KARMA_TIERS.ILL_FAMED],
		[-50, KARMA_TIERS.WANTED]
	])("tells a player with a karma of %i what people know of them, without the number", async (karma, tier) => {
		const player = createTestPlayer({ karma });

		const { response } = await runSmallEvent(smallEventFuncs, player);

		expect({ ...packetOf(response, SmallEventReputationPacket) }).toEqual({ tier });
		expect(player.karma).toBe(karma);
	});
});
