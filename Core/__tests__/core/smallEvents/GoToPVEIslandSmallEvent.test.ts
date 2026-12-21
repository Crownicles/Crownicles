import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/goToPVEIsland";
import { Maps } from "../../../src/core/maps/Maps";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorGoToPVEIslandData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import {
	AFFECTION_CASES, afflict, createTestPlayer, offeredReactions, runSmallEvent, SmallEventRun, TestPlayer, useSmallEventHarness
} from "./SmallEventHarness";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", async () => ({
	withLockedPlayerAndMissionsSafe: (await import("./SmallEventHarness")).lockedPlayerPassthrough
}));

const PRICE = 2;

type IslandPlayer = TestPlayer & {
	getTravelCostThisWeek: () => Promise<number>;
	getCumulativeEnergy: () => number;
	getMaxCumulativeEnergy: () => number;
};

function createIslandPlayer(affection: Effect | null): IslandPlayer {
	return afflict(Object.assign(createTestPlayer({ guildId: 3 }), {
		getTravelCostThisWeek: (): Promise<number> => Promise.resolve(PRICE),
		getCumulativeEnergy: (): number => 40,
		getMaxCumulativeEnergy: (): number => 100
	}), affection);
}

function offeredReactionTypes(run: SmallEventRun): string[] {
	return offeredReactions(run).map(reaction => reaction.type);
}

describe("boat to the island small event", () => {
	useSmallEventHarness();

	beforeEach(() => {
		vi.spyOn(Maps, "getGuildMembersOnBoat").mockResolvedValue([]);
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue({} as never);
	});

	it.each(AFFECTION_CASES)("keeps a player ashore only during an affection that frightens them (%s)", async (_id, affection) => {
		const run = await runSmallEvent(smallEventFuncs, createIslandPlayer(affection));

		const fearful = affection?.effects.fearful === true;
		expect(offeredReactionTypes(run)).toEqual(fearful
			? [ReactionCollectorRefuseReaction.name]
			: [ReactionCollectorAcceptReaction.name, ReactionCollectorRefuseReaction.name]);
		expect((run.collector?.creationPacket.data.data as ReactionCollectorGoToPVEIslandData).fearAffectionId)
			.toBe(fearful ? affection?.id : undefined);
	});
});
