import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	buildMissionSlot, buildPlayer, completedPackets, setupMissionsControllerHarness
} from "../missions/MissionsControllerFixture";
import { makeInventorySlot } from "../report/CityPlayerFixture";
import DrinkCommand from "../../../src/commands/player/DrinkCommand";
import { RecipeDiscoveryService } from "../../../src/core/cooking/RecipeDiscoveryService";
import { PlayerCookingRecipe } from "../../../src/core/database/game/models/PlayerCookingRecipe";
import {
	InventorySlot, InventorySlots
} from "../../../src/core/database/game/models/InventorySlot";
import { CampaignData } from "../../../src/data/Campaign";
import { Campaign } from "../../../src/core/missions/Campaign";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import { missionInterface as havePotions } from "../../../src/core/missions/interfaces/havePotions";
import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { InventoryConstants } from "../../../../Lib/src/constants/InventoryConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../../Lib/src/types/Effect";

const mocks = vi.hoisted(() => ({
	withLockedEntities: vi.fn(),
	importCompiledFolderExports: vi.fn()
}));

vi.mock("../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: mocks.withLockedEntities
}));
vi.mock("../../../src/core/utils/DynamicImportUtils", () => ({
	importCompiledFolderExports: mocks.importCompiledFolderExports
}));
vi.mock("../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => () => undefined,
	CommandUtils: { DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] } }
}));

function pendingDose(recipeId: string): PlayerCookingRecipe {
	const row = Object.assign(Object.create(PlayerCookingRecipe.prototype) as PlayerCookingRecipe, {
		recipeId, firstDosePending: 1
	});
	vi.spyOn(row, "update").mockImplementation(values => Promise.resolve(Object.assign(row, values)));
	return row;
}

function potion(itemId: number, slot = 0): InventorySlot {
	return makeInventorySlot({
		slot, itemCategory: ItemCategory.POTION, itemId
	});
}

describe("first remedy doses", () => {
	const harness = setupMissionsControllerHarness(mocks, { havePotions });
	const missions = CampaignData.getMissions();
	const potionsIndex = missions.findIndex(mission => mission.missionId === "havePotions");
	const inventory = [potion(1)];

	function assignCampaign(index: number): void {
		const mission = missions[index];
		harness.campaignSlot = buildMissionSlot({
			...mission, expiresAt: null, numberDone: mission.missionObjective - 1
		});
		harness.missionSlots = [harness.campaignSlot];
		harness.locked.missionInfo.campaignBlob = "1".repeat(index) + "0".repeat(missions.length - index);
		harness.locked.missionInfo.campaignProgression = index + 1;
	}

	beforeEach(() => {
		vi.mocked(Campaign.updatePlayerCampaign).mockRestore();
		Object.assign(harness.logs, { logMissionCampaignProgress: vi.fn().mockResolvedValue(undefined) });
		vi.spyOn(harness.locked.player, "addTokensAndGetActualGain").mockImplementation(({ amount }) => Promise.resolve(amount));
		inventory.splice(0, inventory.length, potion(1));
		vi.spyOn(InventorySlots, "getOfPlayer").mockImplementation((_id, includePocket) =>
			Promise.resolve(includePocket ? inventory : inventory.slice(0, 1)));
		vi.spyOn(harness.locked.player, "giveItem").mockImplementation(item => {
			if (inventory.length > 1) {
				return Promise.resolve(false);
			}
			inventory.push(potion(item.id, InventoryConstants.REMEDY_POCKET));
			return Promise.resolve(true);
		});
		vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([]);
	});

	it("completes the active campaign with the first dose on learning and forwards its reward", async () => {
		assignCampaign(potionsIndex);
		const dose = pendingDose("remedy_hot_soup");
		vi.spyOn(PlayerCookingRecipe, "findOrCreate").mockResolvedValue([dose, true]);
		const response: CrowniclesPacket[] = [];
		await PlayerCookingRecipe.discoverRecipe(buildPlayer(), dose.recipeId, undefined, response);

		expect(inventory.map(slot => slot.itemId)).toEqual([1, 100]);
		expect(dose.firstDosePending).toBe(0);
		expect(harness.locked.missionInfo.campaignProgression).toBe(potionsIndex + 2);
		expect(completedPackets(response)).toMatchObject([{
			missions: [{ missionId: "havePotions", numberDone: 2 }],
			nextCampaignMission: { missionId: missions[potionsIndex + 1].missionId }
		}]);
	});

	it("counts a queued dose only when collected, even if the next dose does not fit", async () => {
		assignCampaign(potionsIndex);
		const player = buildPlayer();
		const dose = pendingDose("remedy_hot_soup");
		vi.spyOn(PlayerCookingRecipe, "findOrCreate").mockResolvedValue([dose, true]);
		const response: CrowniclesPacket[] = [];
		inventory.push(potion(98, InventoryConstants.REMEDY_POCKET));
		await PlayerCookingRecipe.discoverRecipe(player, dose.recipeId, undefined, response);
		expect(dose.firstDosePending).toBe(1);
		expect(harness.campaignSlot?.missionId).toBe("havePotions");
		expect(response).toEqual([]);

		inventory.pop();
		harness.locked.player.set({
			affectionId: Effect.FEVERISH.id, affectionLastsUntilTrigger: true
		}, { raw: true });
		const later = pendingDose("remedy_moon_infusion");
		vi.spyOn(PlayerCookingRecipe, "pendingDoseCount").mockResolvedValue(2);
		vi.spyOn(PlayerCookingRecipe, "findAll").mockResolvedValue([dose, later]);
		await new DrinkCommand().execute(response, player, {}, {
			frontEndOrigin: "discord", frontEndSubOrigin: "guild"
		});
		expect([dose.firstDosePending, later.firstDosePending]).toEqual([0, 1]);
		expect(response[0]).toMatchObject({
			reactions: expect.arrayContaining([{
				type: "ReactionCollectorDrinkReaction",
				data: expect.objectContaining({ cure: { affectionId: "feverish", remainingAffectionId: "sick", doses: 1 } })
			}])
		});
		expect(completedPackets(response)).toMatchObject([{ missions: [{ missionId: "havePotions", numberDone: 2 }] }]);
		expect(harness.locked.missionInfo.campaignProgression).toBe(potionsIndex + 2);
	});

	it("includes a milestone dose completing the newly assigned campaign in the same reward packet", async () => {
		assignCampaign(potionsIndex - 1);
		const dose = pendingDose("remedy_healing_balm");
		vi.mocked(RecipeDiscoveryService.syncProgressionRecipes).mockRestore();
		vi.spyOn(PlayerCookingRecipe, "isRecipeDiscovered").mockImplementation((_player, id) => Promise.resolve(id !== dose.recipeId));
		vi.spyOn(PlayerCookingRecipe, "findOrCreate").mockResolvedValue([dose, true]);
		const response: CrowniclesPacket[] = [];
		const previous = missions[potionsIndex - 1];
		await MissionsController.update(buildPlayer(), response, { missionId: previous.missionId });

		expect(harness.locked.missionInfo.campaignProgression).toBe(potionsIndex + 2);
		expect(harness.rewards.gems.map(reward => reward.amount)).toEqual([previous.gemsToWin + missions[potionsIndex].gemsToWin]);
		expect(completedPackets(response)).toMatchObject([{
			missions: [{ missionId: previous.missionId }, { missionId: "havePotions", numberDone: 2 }],
			discoveredRecipes: [{ recipeId: dose.recipeId, firstDose: true }],
			nextCampaignMission: { missionId: missions[potionsIndex + 1].missionId }
		}]);
	});

	it.each([
		[Effect.DRUNK, 99],
		[Effect.ASTRAY, 99],
		[Effect.FEVERISH, 100],
		[Effect.INJURED, 102],
		[Effect.NO_EFFECT, 102]
	] as const)("fills the last pocket for %s, keeping the other doses pending", async (affection, expectedId) => {
		const player = harness.locked.player;
		player.affectionId = affection.id;
		player.affectionLastsUntilTrigger = true;
		if (affection === Effect.INJURED) {
			inventory[0] = potion(102);
		}
		const rows = ["remedy_healing_balm", "remedy_hot_soup", "remedy_moon_infusion"].map(pendingDose);
		vi.spyOn(PlayerCookingRecipe, "pendingDoseCount").mockResolvedValue(rows.length);
		vi.spyOn(PlayerCookingRecipe, "findAll").mockResolvedValue(rows);
		await PlayerCookingRecipe.collectFirstDoses(player.id, []);
		expect(inventory[1]).toMatchObject({ slot: InventoryConstants.REMEDY_POCKET, itemId: expectedId });
		expect(rows.filter(row => row.firstDosePending === 1)).toHaveLength(2);
	});
});
