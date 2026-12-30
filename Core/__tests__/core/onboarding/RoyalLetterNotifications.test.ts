import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/database/game/models/PlayerMissionsInfo", () => ({
	PlayerMissionsInfo: {
		findAll: vi.fn(), update: vi.fn()
	}
}));
vi.mock("../../../src/core/database/game/models/Player", () => ({
	Player: { findAll: vi.fn() }
}));
vi.mock("../../../src/core/utils/PacketUtils", () => ({
	PacketUtils: { sendNotifications: vi.fn() }
}));

import { processDueRoyalLetterNotifications } from "../../../src/core/onboarding/RoyalLetterNotifications";
import { PlayerMissionsInfo } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { Player } from "../../../src/core/database/game/models/Player";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import { RoyalLetterNotificationPacket } from "../../../../Lib/src/packets/notifications/RoyalLetterNotificationPacket";

const NOW = new Date(2026, 8, 27, 18);
const HOUR_MS = 3_600_000;
const { DELAYS_HOURS } = OnboardingConstants.ROYAL_MAIL;

function newcomer(playerId: number, royalLettersReceived: number, hoursSinceLastLetter: number): PlayerMissionsInfo {
	return {
		playerId,
		royalLettersReceived,
		lastRoyalLetterAt: new Date(NOW.valueOf() - hoursSinceLastLetter * HOUR_MS)
	} as PlayerMissionsInfo;
}

describe("royal letter notifications", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("announces once each newcomer whose next letter is due, and stores the announced letter before sending", async () => {
		vi.mocked(PlayerMissionsInfo.findAll).mockResolvedValue([
			newcomer(1, 0, DELAYS_HOURS[0]),
			newcomer(2, 2, DELAYS_HOURS[2] + 5),
			newcomer(3, 2, DELAYS_HOURS[2] - 1)
		]);
		vi.mocked(Player.findAll).mockResolvedValue([{ keycloakId: "first" }, { keycloakId: "third-letter" }] as Player[]);

		await processDueRoyalLetterNotifications(NOW);

		expect(PlayerMissionsInfo.update).toHaveBeenCalledTimes(2);
		expect(PlayerMissionsInfo.update).toHaveBeenCalledWith({ royalLettersNotified: 1 }, { where: { playerId: [1] } });
		expect(PlayerMissionsInfo.update).toHaveBeenCalledWith({ royalLettersNotified: 3 }, { where: { playerId: [2] } });
		expect(vi.mocked(Player.findAll).mock.calls[0][0]).toMatchObject({
			where: {
				id: [1, 2], banned: false
			}
		});
		const packets = vi.mocked(PacketUtils.sendNotifications).mock.calls[0][0];
		expect(packets.every(packet => packet instanceof RoyalLetterNotificationPacket)).toBe(true);
		expect(packets.map(packet => packet.keycloakId)).toEqual(["first", "third-letter"]);
		expect(vi.mocked(PlayerMissionsInfo.update).mock.invocationCallOrder[1])
			.toBeLessThan(vi.mocked(PacketUtils.sendNotifications).mock.invocationCallOrder[0]);
	});

	it("sends nothing while no letter is due", async () => {
		vi.mocked(PlayerMissionsInfo.findAll).mockResolvedValue([newcomer(3, 2, DELAYS_HOURS[2] - 1)]);

		await processDueRoyalLetterNotifications(NOW);

		expect(PlayerMissionsInfo.update).not.toHaveBeenCalled();
		expect(PacketUtils.sendNotifications).not.toHaveBeenCalled();
	});
});
