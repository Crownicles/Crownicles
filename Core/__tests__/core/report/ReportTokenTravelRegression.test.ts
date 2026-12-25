import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import type {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	asMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import type { Player } from "../../../src/core/database/game/models/Player";
import { PlayerSmallEvents } from "../../../src/core/database/game/models/PlayerSmallEvent";
import { Maps } from "../../../src/core/maps/Maps";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { createUseTokensCollector } from "../../../src/core/report/ReportTokenService";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { Effect } from "../../../../Lib/src/types/Effect";
import * as PlayerAlterations from "../../../src/core/alterations/PlayerAlterations";

let capturedEndCallback: ((collector: { getFirstReaction: () => unknown }, response: CrowniclesPacket[]) => Promise<void>) | undefined;

const OVERDUE_SMALL_EVENT_MINUTES = 82;
const TRAVELLED_MINUTES_BEFORE_TOKEN = 92;

vi.mock("../../../src/core/missions/MissionsController", () => ({
	MissionsController: {
		update: vi.fn().mockResolvedValue(undefined)
	}
}));

vi.mock("../../../src/core/utils/BlockingUtils", () => ({
	BlockingUtils: {
		blockPlayer: vi.fn(),
		unblockPlayer: vi.fn()
	}
}));

vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(_collector: unknown, _context: unknown, _options: unknown, endCallback: typeof capturedEndCallback) {
			capturedEndCallback = endCallback;
		}

		block(): this {
			return this;
		}

		build(): this {
			return this;
		}
	}
}));

vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));

describe("report token travel", () => {
	const player = {
		id: 1,
		keycloakId: "token-user",
		tokens: 10,
		effectId: "no_effect",
		effectEndDate: new Date(0),
		startTravelDate: new Date(0),
		useTokens: vi.fn().mockResolvedValue(undefined),
		save: vi.fn().mockResolvedValue(undefined),
		getActivity: (): Effect => Effect.NO_EFFECT
	};

	beforeEach(() => {
		capturedEndCallback = undefined;
		vi.clearAllMocks();
		vi.spyOn(Maps, "isLeavingPveIsland").mockReturnValue(false);
		vi.mocked(withLockedPlayerAndMissions).mockImplementation(async (_playerId, callback) => await callback(player as Player));
	});

	it("does not move the player backwards when the next small event is overdue", async () => {
		const now = Date.now();
		const originalStartTravelTime = now - minutesToMilliseconds(asMinutes(TRAVELLED_MINUTES_BEFORE_TOKEN));
		player.effectEndDate = new Date(originalStartTravelTime);
		player.startTravelDate = new Date(originalStartTravelTime);
		vi.spyOn(TravelTime, "getTravelData").mockResolvedValue({
			nextSmallEventTime: now - minutesToMilliseconds(asMinutes(OVERDUE_SMALL_EVENT_MINUTES))
		} as Awaited<ReturnType<typeof TravelTime.getTravelData>>);
		vi.spyOn(PlayerSmallEvents, "getLastOfPlayer").mockResolvedValue(null);
		vi.spyOn(Maps, "isArrived").mockReturnValue(false);

		createUseTokensCollector(player as Player, 1, {} as PacketContext, []);

		if (!capturedEndCallback) {
			throw new Error("Expected use-tokens collector callback to be set");
		}
		await capturedEndCallback({
			getFirstReaction: () => ({ reaction: { type: ReactionCollectorAcceptReaction.name } })
		}, []);

		expect(player.startTravelDate.valueOf()).toBe(originalStartTravelTime);
	});

	it("makes the affection live the way to the next small event only, not the activity the tokens end", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		const now = Date.now();
		const occupiedMinutesLeft = 20;
		const minutesToNextSmallEvent = 6;
		const affectionStart = now - minutesToMilliseconds(asMinutes(10));
		const affectionEnd = now + minutesToMilliseconds(asMinutes(30));
		const occupiedPlayer = {
			...player,
			effectId: Effect.OCCUPIED.id,
			effectEndDate: new Date(now + minutesToMilliseconds(asMinutes(occupiedMinutesLeft))),
			startTravelDate: new Date(now - minutesToMilliseconds(asMinutes(TRAVELLED_MINUTES_BEFORE_TOKEN))),
			affectionStartDate: new Date(affectionStart),
			affectionEndDate: new Date(affectionEnd),
			getActivity: (): Effect => Effect.OCCUPIED,
			effectRemainingTime: (): number => minutesToMilliseconds(asMinutes(occupiedMinutesLeft))
		};
		vi.mocked(withLockedPlayerAndMissions).mockImplementation(async (_playerId, callback) => await callback(occupiedPlayer as unknown as Player));
		vi.spyOn(PlayerAlterations, "endAlterationUnderLock").mockResolvedValue(true);
		vi.spyOn(TravelTime, "getTravelData").mockResolvedValue({
			nextSmallEventTime: now + minutesToMilliseconds(asMinutes(minutesToNextSmallEvent))
		} as Awaited<ReturnType<typeof TravelTime.getTravelData>>);
		vi.spyOn(PlayerSmallEvents, "getLastOfPlayer").mockResolvedValue(null);
		vi.spyOn(Maps, "isArrived").mockReturnValue(false);

		createUseTokensCollector(occupiedPlayer as unknown as Player, 2, {} as PacketContext, []);
		await capturedEndCallback?.({
			getFirstReaction: () => ({ reaction: { type: ReactionCollectorAcceptReaction.name } })
		}, []);
		vi.useRealTimers();

		const skipped = minutesToMilliseconds(asMinutes(minutesToNextSmallEvent));
		expect(occupiedPlayer.affectionStartDate.valueOf()).toBe(affectionStart - skipped);
		expect(occupiedPlayer.affectionEndDate.valueOf()).toBe(affectionEnd - skipped);
	});

	it("stops at the end of the road leaving the PVE island, without rewarding time never travelled", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		const now = Date.now();
		const roadMinutes = 5;
		const travelledMinutes = 1;
		const startTravelTime = now - minutesToMilliseconds(asMinutes(travelledMinutes));
		const leavingPlayer = {
			...player,
			startTravelDate: new Date(startTravelTime)
		};
		vi.mocked(withLockedPlayerAndMissions).mockImplementation(async (_playerId, callback) => await callback(leavingPlayer as unknown as Player));
		vi.spyOn(Maps, "isLeavingPveIsland").mockReturnValue(true);
		vi.spyOn(TravelTime, "getTravelData").mockResolvedValue({
			travelEndTime: startTravelTime + minutesToMilliseconds(asMinutes(roadMinutes)),
			nextSmallEventTime: startTravelTime + Constants.REPORT.TIME_BETWEEN_MINI_EVENTS
		} as Awaited<ReturnType<typeof TravelTime.getTravelData>>);
		vi.spyOn(PlayerSmallEvents, "getLastOfPlayer").mockResolvedValue(null);
		vi.spyOn(Maps, "isArrived").mockReturnValue(true);

		createUseTokensCollector(leavingPlayer as unknown as Player, 1, {} as PacketContext, []);
		await capturedEndCallback?.({
			getFirstReaction: () => ({ reaction: { type: ReactionCollectorAcceptReaction.name } })
		}, []);
		vi.useRealTimers();

		expect(leavingPlayer.startTravelDate.valueOf()).toBe(now - minutesToMilliseconds(asMinutes(roadMinutes)));
	});
});
