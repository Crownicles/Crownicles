import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/missions/MissionsController", () => ({
	MissionsController: { update: vi.fn().mockResolvedValue(undefined) }
}));

import { smallEventFuncs } from "../../../src/core/smallEvents/space";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import type Player from "../../../src/core/database/game/models/Player";
import { SpaceUtils } from "../../../src/core/utils/SpaceUtils";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SpaceConstants } from "../../../../Lib/src/constants/SpaceConstants";
import type {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	SmallEventSpaceInitialPacket, SmallEventSpaceResultPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import type { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";

const context = { keycloakId: "traveller" } as PacketContext;

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(PacketUtils, "sendPackets").mockReturnValue(undefined);
	vi.spyOn(SpaceUtils, "getNeoWSFeed").mockResolvedValue([]);
	vi.spyOn(RandomUtils.crowniclesRandom, "pick").mockImplementation(values => values.includes("neoWS" as never) ? "neoWS" as never : values[0]);
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("space small event", () => {
	it("tells later what the oracle saw, in the sceneries of the encounter", async () => {
		const response: CrowniclesPacket[] = [];
		await smallEventFuncs.executeSmallEvent({ id: 1 } as Player, {
			response, context, playerActiveObjects: {} as PlayerActiveObjects, sceneries: ["desert", "coast"]
		});

		expect(response).toHaveLength(1);
		expect(response[0]).toBeInstanceOf(SmallEventSpaceInitialPacket);
		expect(PacketUtils.sendPackets).not.toHaveBeenCalled();

		vi.advanceTimersByTime(SpaceConstants.WAIT_TIME_BEFORE_SEARCH);

		expect(PacketUtils.sendPackets).toHaveBeenCalledExactlyOnceWith(context, [expect.any(SmallEventSpaceResultPacket)]);
		expect(vi.mocked(PacketUtils.sendPackets).mock.calls[0][1][0]).toMatchObject({
			chosenEvent: "neoWS", sceneries: ["desert", "coast"]
		});
	});
});
