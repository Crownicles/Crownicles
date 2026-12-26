import {describe, expect, it} from "vitest";
import {MessageQuota} from "../../src/services/MessageQuota";
import {WebSocketConstants} from "../../src/constants/WebSocketConstants";

function send(quota: MessageQuota, count: number, now: number): number {
	return Array.from({length: count}, () => quota.accepts(now)).filter(Boolean).length;
}

describe("messages a socket may send", () => {
	it("takes a burst as large as the reserve, then refuses the rest", () => {
		expect(send(new MessageQuota(), WebSocketConstants.MESSAGE_RESERVE + 5, 0)).toBe(WebSocketConstants.MESSAGE_RESERVE);
	});

	it("refills over time, never beyond the reserve", () => {
		const quota = new MessageQuota();
		send(quota, WebSocketConstants.MESSAGE_RESERVE, 0);
		expect(send(quota, 100, 1_000)).toBe(WebSocketConstants.MESSAGES_PER_SECOND);
		expect(send(quota, 1_000, 3_600_000)).toBe(WebSocketConstants.MESSAGE_RESERVE);
	});

	it("does not take back what a clock set backwards would remove", () => {
		const quota = new MessageQuota();
		expect(quota.accepts(10_000)).toBe(true);
		expect(quota.accepts(0)).toBe(true);
	});
});
