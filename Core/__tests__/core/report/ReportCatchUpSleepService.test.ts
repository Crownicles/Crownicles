import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/alterations/ActivityExits", () => ({
	catchUpSleepUnderLock: vi.fn()
}));

import { catchUpSleepUnderLock } from "../../../src/core/alterations/ActivityExits";
import { catchUpSleepOrRefuseBedUnderLock } from "../../../src/core/report/ReportCatchUpSleepService";
import { Player } from "../../../src/core/database/game/models/Player";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBedCooldownRes,
	CommandReportCatchUpSleepRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";

const NEXT_BED = 1_800_000_000_000;

const player = { spendMoney: vi.fn().mockResolvedValue(undefined) };

beforeEach(() => {
	vi.clearAllMocks();
});

describe("catchUpSleepOrRefuseBedUnderLock", () => {
	it("tells when the beds are available again to a player with no sleep to catch up, who pays nothing", async () => {
		vi.mocked(catchUpSleepUnderLock).mockResolvedValue(null);
		const response: CrowniclesPacket[] = [];

		expect(await catchUpSleepOrRefuseBedUnderLock(player as unknown as Player, {
			response, nextBedAvailableAt: NEXT_BED, reason: NumberChangeReason.INN_ROOM, price: 300
		})).toBe(false);

		expect(response).toEqual([expect.objectContaining({
			constructor: CommandReportBedCooldownRes,
			nextAvailableAt: NEXT_BED
		})]);
		expect(player.spendMoney).not.toHaveBeenCalled();
	});

	it("makes a tired player pay the inn room for the sleep they catch up", async () => {
		vi.mocked(catchUpSleepUnderLock).mockResolvedValue(120);
		const response: CrowniclesPacket[] = [];

		expect(await catchUpSleepOrRefuseBedUnderLock(player as unknown as Player, {
			response, nextBedAvailableAt: NEXT_BED, reason: NumberChangeReason.INN_ROOM, price: 300
		})).toBe(true);

		expect(catchUpSleepUnderLock).toHaveBeenCalledWith(player, {
			notice: {
				response, notify: true
			},
			reason: NumberChangeReason.INN_ROOM
		});
		expect(player.spendMoney).toHaveBeenCalledWith({
			response, amount: 300, reason: NumberChangeReason.INN_ROOM
		});
		expect(response).toEqual([expect.objectContaining({
			constructor: CommandReportCatchUpSleepRes,
			sleepMinutes: 120,
			moneySpent: 300
		})]);
	});

	it("lets a tired player catch up their sleep for free in the bed of their home", async () => {
		vi.mocked(catchUpSleepUnderLock).mockResolvedValue(45);
		const response: CrowniclesPacket[] = [];

		await catchUpSleepOrRefuseBedUnderLock(player as unknown as Player, {
			response, nextBedAvailableAt: NEXT_BED, reason: NumberChangeReason.HOME_BED
		});

		expect(player.spendMoney).not.toHaveBeenCalled();
		expect(response).toHaveLength(1);
		expect(response[0]).toBeInstanceOf(CommandReportCatchUpSleepRes);
		expect((response[0] as CommandReportCatchUpSleepRes).moneySpent).toBeUndefined();
	});
});
