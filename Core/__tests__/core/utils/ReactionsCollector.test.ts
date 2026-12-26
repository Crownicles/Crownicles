import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	REACTION_COLLECTOR_STOP_REASONS, ReactionCollectorStopPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorStopPacket";
import { CrowniclesPacket, PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { ReactionCollectorController, ReactionCollectorInstance } from "../../../src/core/utils/ReactionsCollector";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import {
	ReactionCollectorResetTimerPacketReq, ReactionCollectorResetTimerPacketRes
} from "../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";

const COLLECTOR_TIME = 5_000;
const PLAYER = "player-keycloak-id";

class TestCollector extends ReactionCollector {
	creationPacket(id: string, endTime: number): ReactionCollectorCreationPacket {
		return {
			id,
			endTime,
			reactions: [this.buildReaction(ReactionCollectorRefuseReaction, {})],
			data: this.buildData(ReactionCollectorRefuseReaction, {})
		};
	}
}

function context(): PacketContext {
	return {
		frontEndOrigin: "test",
		frontEndSubOrigin: "test",
		keycloakId: PLAYER,
		webSocket: {}
	};
}

function stopPacketOf(packets: CrowniclesPacket[]): ReactionCollectorStopPacket {
	const stop = packets.find(packet => packet instanceof ReactionCollectorStopPacket);
	expect(stop).toBeDefined();
	return stop as ReactionCollectorStopPacket;
}

function buildCollector(reactionLimit = 1): {
	collector: ReactionCollectorInstance;
	closingPackets: CrowniclesPacket[];
} {
	const closingPackets: CrowniclesPacket[] = [];
	const collector = new ReactionCollectorInstance(
		new TestCollector(),
		context(),
		{
			time: COLLECTOR_TIME,
			reactionLimit,
			allowedPlayerKeycloakIds: [PLAYER]
		},
		(_collector, packets) => {
			closingPackets.push(...packets);
		}
	);
	collector.build();
	return {
		collector,
		closingPackets
	};
}

describe("ReactionCollectorInstance closing reason", () => {
	beforeEach(() => {
		vi.useFakeTimers();

		// An expiring collector publishes its own packets; the closing callback is what this asserts on
		vi.spyOn(PacketUtils, "sendPackets").mockImplementation(() => {});
		return () => {
			vi.useRealTimers();
			vi.restoreAllMocks();
		};
	});

	it("reports a collector answered by the player as resolved", async () => {
		const {
			collector, closingPackets
		} = buildCollector();

		await collector.react(PLAYER, 0, []);

		expect(stopPacketOf(closingPackets).reason).toBe(REACTION_COLLECTOR_STOP_REASONS.RESOLVED);
	});

	it.each([
		{reactionLimit: 2, expectedStops: 1},
		{reactionLimit: 0, expectedStops: 0},
		{reactionLimit: -1, expectedStops: 0}
	])("resolves only after the configured number of answers (limit: $reactionLimit)", async ({reactionLimit, expectedStops}): Promise<void> => {
		const {collector, closingPackets} = buildCollector(reactionLimit);
		await collector.react(PLAYER, 0, []);
		expect(closingPackets).toEqual([]);
		await collector.react(PLAYER, 0, []);
		expect(collector.getReactionsHistory()).toHaveLength(2);
		expect(closingPackets.filter(packet => packet instanceof ReactionCollectorStopPacket)).toHaveLength(expectedStops);
		await collector.end([]);
	});

	it("accepts only one of two simultaneous frontend answers to a single-choice collector", async () => {
		const {collector, closingPackets} = buildCollector();
		const responses: CrowniclesPacket[][] = [[], []];
		await Promise.all(responses.map(response => ReactionCollectorController.reactPacket(response, {
			id: collector.creationPacket.id,
			keycloakId: PLAYER,
			reactionIndex: 0
		})));
		expect(collector.getReactionsHistory()).toHaveLength(1);
		expect(responses.flat().filter(packet => packet instanceof ReactionCollectorStopPacket)).toHaveLength(1);
		expect(closingPackets).toHaveLength(1);
	});

	it("does not accept a reaction whose filter completes after the collector closes", async () => {
		const {collector, closingPackets} = buildCollector();
		const response: CrowniclesPacket[] = [];
		const pending = collector.react(PLAYER, 0, response);
		await collector.end(closingPackets);
		await pending;
		expect(collector.getReactionsHistory()).toEqual([]);
		expect(response).toEqual([]);
	});

	it("discards an unpublished collector without running its reward callback or retaining its block", async () => {
		const {collector, closingPackets} = buildCollector();
		collector.block(PLAYER, BlockingConstants.REASONS.SHOP);
		ReactionCollectorController.discardUnpublishedCollectors([collector.creationPacket]);
		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME);
		expect(ReactionCollectorController.getCollectorsOfPlayer(PLAYER)).not.toContain(collector);
		expect(BlockingUtils.isPlayerBlockedWithReason(PLAYER, BlockingConstants.REASONS.SHOP)).toBe(false);
		expect(closingPackets).toEqual([]);
	});

	it("restores a shared collector only for its explicit participants", async () => {
		const collector = new ReactionCollectorInstance(new TestCollector(), context(), {
			allowedPlayerKeycloakIds: [PLAYER, "buyer"],
			visiblePlayerKeycloakIds: [PLAYER, "buyer"]
		}, () => undefined);
		collector.build();
		expect(ReactionCollectorController.getCollectorsOfPlayer(PLAYER)).toContain(collector);
		expect(ReactionCollectorController.getCollectorsOfPlayer("buyer")).toContain(collector);
		expect(ReactionCollectorController.getCollectorsOfPlayer("outsider")).not.toContain(collector);
		await collector.end([]);
		expect(ReactionCollectorController.getCollectorsOfPlayer("buyer")).not.toContain(collector);
	});

	it("reports a collector closed by the flow as resolved", async () => {
		const {
			collector, closingPackets
		} = buildCollector();

		await collector.end([]);

		expect(stopPacketOf(closingPackets).reason).toBe(REACTION_COLLECTOR_STOP_REASONS.RESOLVED);
	});

	it("reports a collector nobody answered in time as expired", async () => {
		const { closingPackets } = buildCollector();

		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME);

		expect(stopPacketOf(closingPackets).reason).toBe(REACTION_COLLECTOR_STOP_REASONS.EXPIRED);
	});
});

describe("ReactionCollectorController.resetTimer", () => {
	const RESET_COLLECTOR_TIME = 60_000;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(PacketUtils, "sendPackets").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("answers with the deadline pushed back by the reset, not the deadline of the creation packet", async () => {
		const collector = new ReactionCollectorInstance(new TestCollector(), context(), { time: RESET_COLLECTOR_TIME }, vi.fn());
		collector.build();
		const creationEndTime = collector.creationPacket.endTime;

		vi.advanceTimersByTime(RESET_COLLECTOR_TIME / 2);
		const response: CrowniclesPacket[] = [];
		ReactionCollectorController.resetTimer(response, {
			reactionCollectorId: collector.creationPacket.id
		} as ReactionCollectorResetTimerPacketReq);

		const answer = response[0] as ReactionCollectorResetTimerPacketRes;
		expect(answer.endTime).toBe(Date.now() + RESET_COLLECTOR_TIME);
		expect(answer.endTime).toBeGreaterThan(creationEndTime);

		vi.advanceTimersByTime(RESET_COLLECTOR_TIME / 2);
		expect(collector.hasEnded).toBeFalsy();

		vi.advanceTimersByTime(RESET_COLLECTOR_TIME / 2);
		await vi.runAllTimersAsync();
		expect(collector.hasEnded).toBe(true);
	});
});

describe("blocks of a collector whose timer is reset", () => {
	const PLAYER = "blocked-player";
	const { CLASS, SELL } = BlockingConstants.REASONS;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(PacketUtils, "sendPackets").mockImplementation(() => {});
	});

	afterEach(() => {
		BlockingUtils.unblockPlayer(PLAYER, CLASS);
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("keeps the player blocked until the new deadline", async () => {
		const { collector } = buildCollector();
		collector.block(PLAYER, CLASS);
		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME / 2);

		collector.resetTimer();

		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME - 1);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([CLASS]);
		await vi.advanceTimersByTimeAsync(2);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([]);
	});

	it("does not block again a player already freed, nor extend their other blocks", async () => {
		const { collector } = buildCollector();
		collector.block(PLAYER, CLASS);
		BlockingUtils.blockPlayer(PLAYER, SELL, COLLECTOR_TIME);
		BlockingUtils.unblockPlayer(PLAYER, CLASS);
		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME / 2);

		collector.resetTimer();

		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([SELL]);
		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME / 2 + 1);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([]);
	});
});

describe("ReactionCollectorInstance.afterEnd", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(PacketUtils, "sendPackets").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("runs once the end callback played the outcome, with the packets it pushed", async () => {
		const order: string[] = [];
		const collector = new ReactionCollectorInstance(new TestCollector(), context(), { time: COLLECTOR_TIME }, (_collector, response) => {
			order.push("end");
			response.push({ outcome: true } as unknown as CrowniclesPacket);
		});
		collector.build();
		collector.afterEnd(response => {
			order.push(`after:${response.some(packet => (packet as unknown as { outcome?: boolean }).outcome)}`);
			return Promise.resolve();
		});

		await collector.end([]);

		expect(order).toEqual(["end", "after:true"]);
	});

	it("also runs when nobody answers before the time runs out, and is found running until then", async () => {
		const { collector } = buildCollector();
		const afterEnd = vi.fn().mockResolvedValue(undefined);
		collector.afterEnd(afterEnd);

		expect(ReactionCollectorController.getRunning(collector.creationPacket)).toBe(collector);
		await vi.advanceTimersByTimeAsync(COLLECTOR_TIME);

		expect(afterEnd).toHaveBeenCalledOnce();
		expect(ReactionCollectorController.getRunning(collector.creationPacket)).toBeNull();
	});
});
