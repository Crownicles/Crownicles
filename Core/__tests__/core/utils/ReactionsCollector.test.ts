import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/utils/PacketUtils", () => ({
	PacketUtils: {
		sendPackets: vi.fn()
	}
}));

import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import {
	ReactionCollectorController, ReactionCollectorInstance
} from "../../../src/core/utils/ReactionsCollector";
import {
	ReactionCollector, ReactionCollectorCreationPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorResetTimerPacketReq, ReactionCollectorResetTimerPacketRes
} from "../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";

const COLLECTOR_TIME = 60_000;

function buildCollector(endCallback = vi.fn()): ReactionCollectorInstance {
	const model: Pick<ReactionCollector, "creationPacket"> = {
		creationPacket: (id, endTime, mainPacket) => ({
			id,
			endTime,
			mainPacket,
			reactions: [] as ReactionCollectorCreationPacket["reactions"]
		}) as ReactionCollectorCreationPacket
	};
	const collector = new ReactionCollectorInstance(model as ReactionCollector, {} as PacketContext, { time: COLLECTOR_TIME }, endCallback);
	collector.build();
	return collector;
}

describe("ReactionCollectorController.resetTimer", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("answers with the deadline pushed back by the reset, not the deadline of the creation packet", async () => {
		const collector = buildCollector();
		const creationEndTime = collector.creationPacket.endTime;

		vi.advanceTimersByTime(COLLECTOR_TIME / 2);
		const response: CrowniclesPacket[] = [];
		ReactionCollectorController.resetTimer(response, {
			reactionCollectorId: collector.creationPacket.id
		} as ReactionCollectorResetTimerPacketReq);

		const answer = response[0] as ReactionCollectorResetTimerPacketRes;
		expect(answer.endTime).toBe(Date.now() + COLLECTOR_TIME);
		expect(answer.endTime).toBeGreaterThan(creationEndTime);

		vi.advanceTimersByTime(COLLECTOR_TIME / 2);
		expect(collector.hasEnded).toBeFalsy();

		vi.advanceTimersByTime(COLLECTOR_TIME / 2);
		await vi.runAllTimersAsync();
		expect(collector.hasEnded).toBe(true);
	});
});

describe("blocks of a collector whose timer is reset", () => {
	const PLAYER = "blocked-player";
	const { CLASS, SELL } = BlockingConstants.REASONS;

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		BlockingUtils.unblockPlayer(PLAYER, CLASS);
		vi.useRealTimers();
	});

	it("keeps the player blocked until the new deadline", () => {
		const collector = buildCollector();
		collector.block(PLAYER, CLASS);
		vi.advanceTimersByTime(COLLECTOR_TIME / 2);

		collector.resetTimer();

		vi.advanceTimersByTime(COLLECTOR_TIME - 1);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([CLASS]);
		vi.advanceTimersByTime(2);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([]);
	});

	it("does not block again a player already freed, nor extend their other blocks", () => {
		const collector = buildCollector();
		collector.block(PLAYER, CLASS);
		BlockingUtils.blockPlayer(PLAYER, SELL, COLLECTOR_TIME);
		BlockingUtils.unblockPlayer(PLAYER, CLASS);
		vi.advanceTimersByTime(COLLECTOR_TIME / 2);

		collector.resetTimer();

		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([SELL]);
		vi.advanceTimersByTime(COLLECTOR_TIME / 2 + 1);
		expect(BlockingUtils.getPlayerBlockingReason(PLAYER)).toEqual([]);
	});
});

describe("ReactionCollectorInstance.afterEnd", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("runs once the end callback played the outcome, with the packets it pushed", async () => {
		const order: string[] = [];
		const collector = buildCollector(vi.fn((_collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => {
			order.push("end");
			response.push({ outcome: true } as unknown as CrowniclesPacket);
		}));
		const afterEnd = vi.fn((response: CrowniclesPacket[]) => {
			order.push(`after:${response.some(packet => (packet as unknown as { outcome?: boolean }).outcome)}`);
			return Promise.resolve();
		});
		collector.afterEnd(afterEnd);

		await collector.end([]);

		expect(order).toEqual(["end", "after:true"]);
	});

	it("also runs when nobody answers before the time runs out, and is found running until then", async () => {
		const collector = buildCollector();
		const afterEnd = vi.fn().mockResolvedValue(undefined);
		collector.afterEnd(afterEnd);

		expect(ReactionCollectorController.getRunning(collector.creationPacket)).toBe(collector);
		vi.advanceTimersByTime(COLLECTOR_TIME);
		await vi.runAllTimersAsync();

		expect(afterEnd).toHaveBeenCalledOnce();
		expect(ReactionCollectorController.getRunning(collector.creationPacket)).toBeNull();
	});
});
