import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn((_playerId: number, body: (player: unknown) => Promise<unknown>) => body(lockedPlayer))
}));

vi.mock("../../../src/core/alterations/ActivityExits", () => ({
	wakeUpUnderLock: vi.fn(),
	setOffUnderLock: vi.fn(),
	computeSetOffCost: vi.fn(),
	getForcedWakeTiredness: vi.fn(),
	getSetOffSlowness: vi.fn()
}));

import * as ActivityExits from "../../../src/core/alterations/ActivityExits";
import {
	buildActivityExitsData, handleSetOff, handleWakeUp
} from "../../../src/core/report/ReportActivityExitService";
import { Player } from "../../../src/core/database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffRefusedRes,
	CommandReportSetOffRes,
	CommandReportWakeUpRefusedRes,
	CommandReportWakeUpRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { SET_OFF_REFUSALS } from "../../../../Lib/src/constants/AlterationConstants";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";

const lockedPlayer = { id: 3 } as Player;
const END = new Date(Date.UTC(2026, 10, 21, 16));

function playerIn(activity: Effect, affection: {
	effect: Effect; remainingMinutes: number;
} | null = null): Player {
	return {
		id: 3,
		getActivity: (): Effect => activity,
		getAffection: (): Effect | null => affection?.effect ?? null,
		affectionRemainingTime: () => asMilliseconds((affection?.remainingMinutes ?? 0) * 60_000),
		getAffectionInheritance: (): Effect[] => []
	} as unknown as Player;
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("buildActivityExitsData", () => {
	it("offers to wake up a sleeping player, with the tiredness it gives", () => {
		vi.mocked(ActivityExits.getForcedWakeTiredness).mockReturnValue(asMilliseconds(7_200_000));

		expect(buildActivityExitsData(playerIn(Effect.SLEEPING), new Date())).toEqual({ wakeUp: { tiredDuration: 7_200_000 } });
	});

	it("offers to set off again on sore feet, with its cost", () => {
		vi.mocked(ActivityExits.computeSetOffCost).mockReturnValue({
			nominalHealthCost: 20,
			healthCost: 30,
			canSetOff: false
		});

		expect(buildActivityExitsData(playerIn(Effect.FEET_HURT), new Date())).toEqual({
			setOff: {
				healthCost: 30,
				canSetOff: false
			}
		});
	});

	it("tells the affection of the player the exit would only prolong, and by half of the tiredness or the slowness", () => {
		vi.mocked(ActivityExits.getForcedWakeTiredness).mockReturnValue(asMilliseconds(7_200_000));
		vi.mocked(ActivityExits.getSetOffSlowness).mockReturnValue(asMilliseconds(3_600_000));
		vi.mocked(ActivityExits.computeSetOffCost).mockReturnValue({
			nominalHealthCost: 20,
			healthCost: 20,
			canSetOff: true
		});
		const sick = {
			effect: Effect.SICK, remainingMinutes: 30
		};

		expect(buildActivityExitsData(playerIn(Effect.SLEEPING, sick), new Date()).wakeUp).toEqual({
			tiredDuration: 7_200_000,
			prolongedAffection: {
				id: Effect.SICK.id, extension: 3_600_000
			}
		});
		expect(buildActivityExitsData(playerIn(Effect.FEET_HURT, sick), new Date()).setOff?.prolongedAffection).toEqual({
			id: Effect.SICK.id, extension: 1_800_000
		});
	});

	it("names the affection a dead drunk player keeps once woken up early", () => {
		vi.mocked(ActivityExits.getForcedWakeTiredness).mockReturnValue(asMilliseconds(7_200_000));
		const deadDrunk = {
			effect: Effect.DEAD_DRUNK, remainingMinutes: 30
		};

		expect(buildActivityExitsData(playerIn(Effect.SLEEPING, deadDrunk), new Date()).wakeUp?.prolongedAffection).toEqual({
			id: Effect.DRUNK.id, extension: 3_600_000
		});
	});

	it("offers nothing during another activity", () => {
		expect(buildActivityExitsData(playerIn(Effect.OCCUPIED), new Date())).toEqual({});
	});
});

describe("handleWakeUp", () => {
	it("tells the affection of the player once awake", async () => {
		vi.mocked(ActivityExits.wakeUpUnderLock).mockResolvedValue({
			affection: Effect.TIRED,
			endDate: END
		});
		const response: CrowniclesPacket[] = [];

		await handleWakeUp(lockedPlayer, response);

		expect(ActivityExits.wakeUpUnderLock).toHaveBeenCalledWith(lockedPlayer, expect.objectContaining({ notify: true }));
		expect(response).toEqual([
			expect.objectContaining({
				constructor: CommandReportWakeUpRes,
				affection: {
					id: Effect.TIRED.id,
					endTime: END.valueOf()
				}
			})
		]);
	});

	it("tells a player who is not asleep anymore", async () => {
		vi.mocked(ActivityExits.wakeUpUnderLock).mockResolvedValue(null);
		const response: CrowniclesPacket[] = [];

		await handleWakeUp(lockedPlayer, response);

		expect(response).toEqual([expect.any(CommandReportWakeUpRefusedRes)]);
	});
});

describe("handleSetOff", () => {
	it("tells the health lost and the affection of the player on the road", async () => {
		vi.mocked(ActivityExits.setOffUnderLock).mockResolvedValue({
			healthLost: 12,
			after: {
				affection: Effect.SLOW,
				endDate: END
			}
		});
		const response: CrowniclesPacket[] = [];

		await handleSetOff(lockedPlayer, response);

		expect(response).toEqual([
			expect.objectContaining({
				constructor: CommandReportSetOffRes,
				healthLost: 12,
				affection: {
					id: Effect.SLOW.id,
					endTime: END.valueOf()
				}
			})
		]);
	});

	it("tells why setting off was refused, with the cost when the health is too low", async () => {
		vi.mocked(ActivityExits.setOffUnderLock).mockResolvedValue({
			refusal: SET_OFF_REFUSALS.NOT_ENOUGH_HEALTH,
			cost: {
				nominalHealthCost: 40,
				healthCost: 60,
				canSetOff: false
			}
		});
		const response: CrowniclesPacket[] = [];

		await handleSetOff(lockedPlayer, response);

		expect(response).toEqual([
			expect.objectContaining({
				constructor: CommandReportSetOffRefusedRes,
				reason: SET_OFF_REFUSALS.NOT_ENOUGH_HEALTH,
				cost: {
					healthCost: 60,
					canSetOff: false
				}
			})
		]);
	});

	it("tells a player whose feet no longer hurt, without a cost", async () => {
		vi.mocked(ActivityExits.setOffUnderLock).mockResolvedValue({ refusal: SET_OFF_REFUSALS.NOT_SORE_FEET });
		const response: CrowniclesPacket[] = [];

		await handleSetOff(lockedPlayer, response);

		expect(response).toHaveLength(1);
		expect(response[0]).toBeInstanceOf(CommandReportSetOffRefusedRes);
		expect((response[0] as CommandReportSetOffRefusedRes).cost).toBeUndefined();
	});
});
