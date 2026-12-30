import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/utils/PacketUtils", () => ({
	PacketUtils: { sendNotifications: vi.fn() }
}));

import { processDueRecoveryNotifications } from "../../../src/core/death/RecoveryNotifications";
import Player from "../../../src/core/database/game/models/Player";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { Effect } from "../../../../Lib/src/types/Effect";
import { PlayerRecoveredNotificationPacket } from "../../../../Lib/src/packets/notifications/PlayerRecoveredNotificationPacket";
import { buildPlayer } from "../database/models/PlayerRowFixture";

const NOW = new Date(Date.UTC(2026, 11, 14, 8));
const HOUR_MS = 3_600_000;

function deadFor(id: number, hours: number): Player {
	return buildPlayer({
		id,
		keycloakId: `dead-${id}`,
		effectId: Effect.DEAD.id,
		effectDuration: Effect.DEAD.timeMinutes,
		effectEndDate: new Date(NOW.valueOf() - hours * HOUR_MS + Effect.DEAD.timeMinutes * 60_000),
		convalescenceNotified: false
	});
}

describe("recovery notifications", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(Player, "update").mockResolvedValue([1]);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("tells once each dead player who rested long enough, and stores it before sending", async () => {
		vi.spyOn(Player, "findAll").mockResolvedValue([deadFor(1, 15), deadFor(2, 3), deadFor(3, 14)]);

		await processDueRecoveryNotifications(NOW);

		expect(vi.mocked(Player.findAll).mock.calls[0][0]).toMatchObject({
			where: {
				convalescenceNotified: false, effectId: Effect.DEAD.id, banned: false
			}
		});
		expect(vi.mocked(Player.update).mock.calls.map(call => call[1])).toEqual([1, 3].map(id => ({
			where: {
				id,
				convalescenceNotified: false,
				effectId: Effect.DEAD.id,
				effectEndDate: deadFor(id, id === 1 ? 15 : 14).effectEndDate
			}
		})));
		const packets = vi.mocked(PacketUtils.sendNotifications).mock.calls[0][0];
		expect(packets.every(packet => packet instanceof PlayerRecoveredNotificationPacket)).toBe(true);
		expect(packets.map(packet => packet.keycloakId)).toEqual(["dead-1", "dead-3"]);
		expect(vi.mocked(Player.update).mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(PacketUtils.sendNotifications).mock.invocationCallOrder[0]);
	});

	it("does not tell a player who came back or died again since being read", async () => {
		vi.spyOn(Player, "findAll").mockResolvedValue([deadFor(1, 15), deadFor(3, 14)]);
		vi.mocked(Player.update).mockResolvedValueOnce([0]).mockResolvedValueOnce([1]);

		await processDueRecoveryNotifications(NOW);

		expect(vi.mocked(PacketUtils.sendNotifications).mock.calls[0][0].map(packet => packet.keycloakId)).toEqual(["dead-3"]);
	});

	it("sends nothing while every dead player still rests", async () => {
		vi.spyOn(Player, "findAll").mockResolvedValue([deadFor(2, 3)]);

		await processDueRecoveryNotifications(NOW);

		expect(Player.update).not.toHaveBeenCalled();
		expect(PacketUtils.sendNotifications).not.toHaveBeenCalled();
	});
});
