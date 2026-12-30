import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { Maps } from "../../../src/core/maps/Maps";
import type Player from "../../../src/core/database/game/models/Player";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { ScheduledReportNotifications } from "../../../src/core/database/game/models/ScheduledReportNotification";

vi.mock("../../../src/app", () => ({ crowniclesInstance: undefined }));

/** Coco Village -> Celestrum Forest */
const FROM_COCO_VILLAGE = 46;

describe("Maps.startTravel", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	// The time gain of a big event outcome belongs to the trip the outcome started, not to the next ones
	it("drops a time gain the trip it belonged to never told", async () => {
		vi.spyOn(TravelTime, "getTravelDataSimplified").mockReturnValue({ travelEndTime: Date.now() } as never);
		vi.spyOn(ScheduledReportNotifications, "scheduleNotification").mockResolvedValue(undefined as never);
		const player = {
			pendingTimeGain: "23.help.10",
			save: vi.fn().mockResolvedValue(undefined),
			getDestinationId: () => 7
		};

		await Maps.startTravel(player as unknown as Player, MapLinkDataController.instance.getById(FROM_COCO_VILLAGE) as never, Date.now());

		expect(player.pendingTimeGain).toBeNull();
		expect(player.save).toHaveBeenCalled();
	});
});
