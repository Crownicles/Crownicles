import {
	beforeEach, describe, expect, it, vi
} from "vitest";

const { countCancellations } = vi.hoisted(() => ({ countCancellations: vi.fn() }));
vi.mock("../../../src/app", () => ({
	crowniclesInstance: { logsDatabase: { countExpeditionCancellationsThisWeek: countCancellations } }
}));

import { getCancellationLoveLost } from "../../../src/core/expeditions/ExpeditionActionHandlers";

describe("love lost by a pet left at home", () => {
	beforeEach(() => {
		countCancellations.mockReset();
	});

	it.each([
		{
			cancellations: 0, loveLost: 0
		},
		{
			cancellations: 1, loveLost: 15
		},
		{
			cancellations: 2, loveLost: 30
		},
		{
			cancellations: 5, loveLost: 60
		}
	])("is $loveLost after $cancellations cancellations this week", async ({
		cancellations, loveLost
	}) => {
		countCancellations.mockResolvedValue(cancellations);
		expect(await getCancellationLoveLost("player")).toBe(loveLost);
		expect(countCancellations).toHaveBeenCalledWith("player");
	});
});
