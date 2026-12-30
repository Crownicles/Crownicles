import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/findPotion";
import { CampaignData } from "../../../src/data/Campaign";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	generateRandomItem, giveItemToPlayer
} from "../../../src/core/utils/ItemUtils";
import { Potion } from "../../../src/data/Potion";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";
import {
	createTestPlayer, runSmallEvent, useSmallEventHarness
} from "./SmallEventHarness";

vi.mock("../../../src/core/utils/ItemUtils", async importOriginal => {
	const actual = await importOriginal<typeof import("../../../src/core/utils/ItemUtils")>();
	return {
		...actual,
		generateRandomItem: vi.fn(actual.generateRandomItem),
		giveItemToPlayer: vi.fn().mockResolvedValue(undefined)
	};
});

const DRAWS = 200;

describe("find potion small event", () => {
	useSmallEventHarness();

	beforeEach(() => {
		vi.mocked(giveItemToPlayer).mockClear();
		vi.mocked(generateRandomItem).mockClear();
	});

	async function potionsFoundOn(missionId: string): Promise<Potion[]> {
		const campaignProgression = CampaignData.getMissions().findIndex(mission => mission.missionId === missionId) + 1;
		vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({ campaignProgression } as never);
		for (let i = 0; i < DRAWS; i++) {
			await runSmallEvent(smallEventFuncs, createTestPlayer());
		}
		return vi.mocked(giveItemToPlayer).mock.calls.map(call => call[3] as Potion);
	}

	it("hands over a potion a newcomer can drink while they learn to", async () => {
		const potions = await potionsFoundOn("drinkPotion");

		expect(potions).toHaveLength(DRAWS);
		expect(potions.every(potion => potion.nature === ItemNature.HEALTH)).toBe(true);
	});

	it("draws among all the potions on any other mission", async () => {
		await potionsFoundOn("chooseClass");

		expect(vi.mocked(generateRandomItem).mock.calls.every(([options]) => options.subType === undefined)).toBe(true);
	});
});
