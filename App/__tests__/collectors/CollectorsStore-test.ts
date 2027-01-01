import { collectorsStore } from "@/src/collectors/CollectorsStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	COLLECTOR_STOP_REASONS, ReactionCollectorStop
} from "ws-packets/src/fromServer/common/ReactionCollectorStop";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { ReactionCollectorReactReq } from "ws-packets/src/fromClient/ReactionCollectorReactReq";
import { ReactionCollectorEnded } from "ws-packets/src/fromServer/common/ReactionCollectorEnded";
import { CommandGetCurrentReactionCollectorsRes } from "ws-packets/src/fromServer/getCurrentReactionCollectors/GetCurrentReactionCollectorsRes";
import { CITY_DATA_KINDS } from "ws-packets/src/fromServer/collectors";
import { ReportStayInCity } from "ws-packets/src/fromServer/report/ReportStayInCity";

function collector(id: string, endTime = Date.now() + 60_000): ReactionCollectorCreation {
	return {
		id,
		endTime,
		data: {
			type: "unknown",
			data: { serverType: "test" }
		},
		reactions: []
	};
}

describe("CollectorsStore", () => {
	beforeEach(() => {
		collectorsStore.reset();
	});

	afterEach(() => collectorsStore.reset());

	it("deduplicates a collector and notifies subscribers when it is removed", () => {
		const listener = jest.fn();
		const unsubscribe = collectorsStore.subscribe(listener);
		const item = collector("collector-dedup");

		collectorsStore.track(item);
		collectorsStore.track(item);
		expect(collectorsStore.getSnapshot()).toHaveLength(1);
		expect(listener).toHaveBeenCalledTimes(1);

		collectorsStore.removeExpired(Number.MAX_SAFE_INTEGER);
		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		expect(listener).toHaveBeenCalledTimes(2);
		unsubscribe();
	});

	it("sends a reaction and invalidates through a resolved stop", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const item = collector("collector-resolved");

		collectorsStore.track(item);
		collectorsStore.react(item.id, 0);
		const sentPacket = sendPacket.mock.calls[0]?.[0] as ReactionCollectorReactReq;
		expect(sentPacket.collectorId).toBe(item.id);
		expect(sentPacket.reactionIndex).toBe(0);
		expect(collectorsStore.getSnapshot()).toHaveLength(1);
		expect(collectorsStore.isAnswerPending(item.id)).toBe(true);

		const stop = new ReactionCollectorStop();
		Object.assign(stop, {
			collectorId: item.id, reason: COLLECTOR_STOP_REASONS.RESOLVED
		});
		const registeredHandler = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registeredHandler.dispatch(ReactionCollectorStop.wireName, stop);
		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		expect(collectorsStore.isAnswerPending(item.id)).toBe(false);
		expect(resolution).toHaveBeenCalledWith("unknown");
		unsubscribe();
	});

	it("dismisses an already-ended collector and refreshes its report", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const item = collector("collector-already-ended");

		collectorsStore.track(item);
		collectorsStore.react(item.id, 0);
		const handlers = sendPacket.mock.calls[0]?.[1];
		handlers[ReactionCollectorEnded.wireName](new ReactionCollectorEnded() as never);

		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		expect(collectorsStore.isAnswerPending(item.id)).toBe(false);
		expect(resolution).toHaveBeenCalledWith("unknown");
		unsubscribe();
		sendPacket.mockRestore();
	});

	it("drops an expired collector without asking for a refresh the server will announce", () => {
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const item = collector("collector-expired");

		collectorsStore.track(item);
		collectorsStore.removeExpired(Number.MAX_SAFE_INTEGER);

		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		expect(resolution).not.toHaveBeenCalled();
		unsubscribe();
	});

	it("never shows a pushed collector the requesting screen answered itself", () => {
		jest.useFakeTimers();
		jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		const listener = jest.fn();
		const unsubscribe = collectorsStore.subscribe(listener);
		const registeredHandler = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const item = collector("collector-answered-by-screen");

		registeredHandler.dispatch(ReactionCollectorCreation.wireName, item);
		collectorsStore.answerWithoutShowing(item.id, 0);
		jest.runOnlyPendingTimers();

		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		expect(listener).not.toHaveBeenCalled();
		unsubscribe();
		jest.useRealTimers();
	});

	it("never resurrects an answered collector whose deferred tracking lands after its stop", () => {
		jest.useFakeTimers();
		jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		const registeredHandler = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		const item = collector("collector-stopped-before-track");

		registeredHandler.dispatch(ReactionCollectorCreation.wireName, item);
		collectorsStore.answerWithoutShowing(item.id, 0);
		const stop = new ReactionCollectorStop();
		Object.assign(stop, {
			collectorId: item.id, reason: COLLECTOR_STOP_REASONS.RESOLVED
		});
		registeredHandler.dispatch(ReactionCollectorStop.wireName, stop);
		jest.runOnlyPendingTimers();

		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		jest.useRealTimers();
	});

	it("still shows a pushed collector nobody answered", () => {
		jest.useFakeTimers();
		const registeredHandler = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");

		registeredHandler.dispatch(ReactionCollectorCreation.wireName, collector("collector-pushed"));
		expect(collectorsStore.getSnapshot()).toHaveLength(0);
		jest.runOnlyPendingTimers();

		expect(collectorsStore.getSnapshot()).toHaveLength(1);
		jest.useRealTimers();
	});

	it("refreshes the report when the server confirms an automatic city stay", () => {
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const registeredHandler = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");

		registeredHandler.dispatch(ReportStayInCity.wireName, new ReportStayInCity());

		expect(resolution).toHaveBeenCalledWith(CITY_DATA_KINDS.CITY);
		unsubscribe();
	});

	it("rehydrates collectors returned after a reconnect", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const current = collector("collector-reconnected");

		collectorsStore.syncCurrent();
		const handlers = sendPacket.mock.calls[0]?.[1];
		const response = new CommandGetCurrentReactionCollectorsRes();
		response.collectors = [current];
		handlers[CommandGetCurrentReactionCollectorsRes.wireName](response as never);

		expect(collectorsStore.getSnapshot()).toEqual([current]);
		collectorsStore.removeExpired(Number.MAX_SAFE_INTEGER);
		sendPacket.mockRestore();
	});

	it("clears collectors and pending answers when the player session ends", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		const item = collector("collector-from-previous-player");
		collectorsStore.track(item);
		collectorsStore.react(item.id, 0);

		collectorsStore.reset();

		expect(collectorsStore.getSnapshot()).toEqual([]);
		expect(collectorsStore.isAnswerPending(item.id)).toBe(false);
		sendPacket.mockRestore();
	});

	it("ignores the old account's collectors returned after a session reset", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		collectorsStore.syncCurrent();
		const handlers = sendPacket.mock.calls[0][1];
		collectorsStore.reset();
		const current = collector("new-account-collector");
		collectorsStore.track(current);
		const oldResponse = new CommandGetCurrentReactionCollectorsRes();
		oldResponse.collectors = [collector("old-account-collector")];
		handlers[CommandGetCurrentReactionCollectorsRes.wireName](oldResponse as never);
		expect(collectorsStore.getSnapshot()).toEqual([current]);
		sendPacket.mockRestore();
	});

	it("does not show an old account's pushed collector deferred across a session reset", () => {
		jest.useFakeTimers();
		const registry = Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry");
		registry.dispatch(ReactionCollectorCreation.wireName, collector("deferred-old-account"));
		collectorsStore.reset();
		jest.runOnlyPendingTimers();
		expect(collectorsStore.getSnapshot()).toEqual([]);
		jest.useRealTimers();
	});

	it("ignores a previous account's answer callback instead of resolving the new account's menu", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const previous = collector("same-menu");
		collectorsStore.track(previous);
		collectorsStore.react(previous.id, 0);
		const handlers = sendPacket.mock.calls[0][1];
		collectorsStore.reset();
		const current = collector("same-menu");
		collectorsStore.track(current);
		collectorsStore.react(current.id, 0);
		handlers[ReactionCollectorEnded.wireName](new ReactionCollectorEnded() as never);
		expect(collectorsStore.getSnapshot()).toEqual([current]);
		expect(collectorsStore.isAnswerPending(current.id)).toBe(true);
		expect(resolution).not.toHaveBeenCalled();
		unsubscribe();
		sendPacket.mockRestore();
	});

	it("gives the buttons back when the answer was lost, then asks what is still open", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const item = collector("collector-lost-answer");
		collectorsStore.track(item);
		collectorsStore.react(item.id, 0);
		expect(collectorsStore.isAnswerPending(item.id)).toBe(true);

		sendPacket.mock.calls[0]?.[2]?.callback?.();
		expect(collectorsStore.isAnswerPending(item.id)).toBe(false);
		expect(sendPacket).toHaveBeenCalledTimes(2);
		sendPacket.mockRestore();
	});

	it("shows a choice answered silently whose answer never reached the server", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const item = collector("collector-lost-silent-answer");
		collectorsStore.answerWithoutShowing(item.id, 0);
		sendPacket.mock.calls[0]?.[2]?.callback?.();
		sendPacket.mock.calls[1]?.[1][CommandGetCurrentReactionCollectorsRes.wireName](
			Object.assign(new CommandGetCurrentReactionCollectorsRes(), { collectors: [item] }) as never
		);
		expect(collectorsStore.getSnapshot()).toEqual([item]);
		sendPacket.mockRestore();
	});

	it("drops a choice the server closed while the app was away, and refreshes what it led to", () => {
		const sendPacket = jest.spyOn(WebSocketClient.getInstance(), "sendPacket").mockImplementation();
		sendPacket.mockClear();
		const resolution = jest.fn();
		const unsubscribe = collectorsStore.subscribeToResolution(resolution);
		const item = collector("collector-settled-away");
		collectorsStore.track(item);
		collectorsStore.react(item.id, 0);
		collectorsStore.syncCurrent();
		const pushedMeanwhile = collector("collector-pushed-meanwhile");
		collectorsStore.track(pushedMeanwhile);
		sendPacket.mock.calls[1]?.[1][CommandGetCurrentReactionCollectorsRes.wireName](
			Object.assign(new CommandGetCurrentReactionCollectorsRes(), { collectors: [] }) as never
		);
		expect(collectorsStore.getSnapshot()).toEqual([pushedMeanwhile]);
		expect(resolution).toHaveBeenCalledWith("unknown");
		unsubscribe();
		sendPacket.mockRestore();
	});
});
