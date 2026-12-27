import {
	afterEach, beforeEach, describe, expect, it, MockInstance, vi
} from "vitest";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { mqttClient } from "../../../src/mqttClient";
import type { Transaction } from "sequelize";
import * as AppNotifications from "../../../src/core/bot/AppNotifications";
import {
	CLS_TRANSACTION_KEY, getCrowniclesNamespace
} from "../../../../Lib/src/locks/CLSNamespace";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

describe("messages Core publishes to the fronts", () => {
	let publish: MockInstance;

	beforeEach(() => {
		vi.spyOn(CrowniclesLogger, "debug").mockImplementation(() => undefined);
		publish = vi.spyOn(mqttClient, "publish").mockImplementation(() => mqttClient);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps an announcement for a front that is down, but never replays a live one", () => {
		PacketUtils.announce({ text: "season" } as never, "topic/kept");
		PacketUtils.broadcast({ text: "blessing" } as never, "topic/live");
		expect(publish).toHaveBeenNthCalledWith(1, "topic/kept", JSON.stringify({ text: "season" }), { retain: true });
		expect(publish.mock.calls[1]).toEqual(["topic/live", JSON.stringify({ text: "blessing" })]);
	});

	it("asks Discord for the settings of the player concerned, without retaining the request", () => {
		PacketUtils.requestDiscordNotificationPreferences({ keycloakId: "hero" });
		const [topic, message, options] = publish.mock.calls[0];
		expect(topic).toMatch(/discord_notification_preferences_request$/u);
		expect(JSON.parse(message)).toEqual({ keycloakId: "hero" });
		expect(options).toBeUndefined();
	});

	it("only asks who wants a notification in the app once the transaction which causes it is over", async () => {
		let commit: (() => void) | undefined;
		const transaction = {
			afterCommit: (hook: () => void) => {
				commit = hook;
			}
		} as unknown as Transaction;
		const toApp = vi.spyOn(AppNotifications, "publishAppNotifications").mockResolvedValue();

		getCrowniclesNamespace().run(() => {
			getCrowniclesNamespace().set(CLS_TRANSACTION_KEY, transaction);
			PacketUtils.sendNotifications([]);
		});
		expect(toApp).not.toHaveBeenCalled();
		commit?.();
		expect(toApp).toHaveBeenCalledTimes(1);

		// Outside any transaction, there is nothing to wait for
		PacketUtils.sendNotifications([]);
		expect(toApp).toHaveBeenCalledTimes(2);
	});
});
