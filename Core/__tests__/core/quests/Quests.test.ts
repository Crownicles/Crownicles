import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	getObtainedQuestsProgress, notifyQuestStepCompleted
} from "../../../src/core/quests/Quests";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	QUEST_IDS, QUEST_UPDATE_KINDS
} from "../../../../Lib/src/constants/QuestConstants";
import { PlantId } from "../../../../Lib/src/constants/PlantConstants";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { Homes } from "../../../src/core/database/game/models/Home";
import { HomeGardenSlots } from "../../../src/core/database/game/models/HomeGardenSlot";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { RecipeDiscoveryService } from "../../../src/core/cooking/RecipeDiscoveryService";
import { RecipeDiscoverySource } from "../../../../Lib/src/constants/CookingConstants";

const player = {
	id: 1,
	keycloakId: "keycloak",
	level: 1,
	cookingLevel: 1
} as never;

type TalismansState = {
	hasTalisman: boolean;
	hasCloneTalisman: boolean;
};

function mockTalismans(state: TalismansState): void {
	vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockResolvedValue(state as never);
}

async function getStepsDone(questId: string): Promise<number | undefined> {
	return (await getObtainedQuestsProgress(player)).find(quest => quest.questId === questId)?.stepsDone;
}

describe("Quests progress", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		mockTalismans({
			hasTalisman: false,
			hasCloneTalisman: false
		});
		vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockResolvedValue(0);
		vi.spyOn(LogsReadRequests, "countSuccessfulExpeditions").mockResolvedValue(0);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([]);
		vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({ getCampaignBlob: () => "0" } as never);
	});

	it("only returns the quests whose first step is completed", async () => {
		expect(await getObtainedQuestsProgress(player)).toEqual([]);

		vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockResolvedValue(1);
		expect(await getObtainedQuestsProgress(player)).toEqual([
			{
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepsDone: 1
			}
		]);
	});

	describe("expedition talismans", () => {
		it("counts meeting Velanna as the first step", async () => {
			vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockResolvedValue(1);
			expect(await getStepsDone(QUEST_IDS.EXPEDITION_TALISMANS)).toBe(1);
		});

		it("counts a successful expedition after the anchor talisman", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: false
			});
			vi.spyOn(LogsReadRequests, "countSuccessfulExpeditions").mockResolvedValue(2);
			expect(await getStepsDone(QUEST_IDS.EXPEDITION_TALISMANS)).toBe(3);
		});

		it("completes the quest with the clone talisman without reading the logs", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: true
			});
			const encounters = vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount");
			const expeditions = vi.spyOn(LogsReadRequests, "countSuccessfulExpeditions");
			expect(await getStepsDone(QUEST_IDS.EXPEDITION_TALISMANS)).toBe(4);
			expect(encounters).not.toHaveBeenCalled();
			expect(expeditions).not.toHaveBeenCalled();
		});

		it("considers the earlier steps done when a later one is, even without their trace in the logs", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: false
			});
			expect(await getStepsDone(QUEST_IDS.EXPEDITION_TALISMANS)).toBe(2);
		});
	});

	describe("cooking recipes", () => {
		it("is obtained with the first recipe learned from a source, the recipes known from the start aside", async () => {
			const witchRecipe = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.WITCH)[0];
			vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([witchRecipe.id]);

			const quest = (await getObtainedQuestsProgress(player)).find(obtained => obtained.questId === QUEST_IDS.COOKING_RECIPES);

			expect(quest).toMatchObject({
				categories: expect.arrayContaining([
					expect.objectContaining({
						categoryId: RecipeDiscoverySource.WITCH,
						found: 1
					})
				])
			});
		});
	});

	describe("seeds", () => {
		it("follows the highest plant planted in the garden", async () => {
			vi.spyOn(Homes, "getOfPlayer").mockResolvedValue({ id: 10 } as never);
			vi.spyOn(HomeGardenSlots, "getHighestPlantedId").mockResolvedValue(PlantId.NIGHT_MUSHROOM);
			expect(await getStepsDone(QUEST_IDS.SEEDS)).toBe(PlantId.NIGHT_MUSHROOM);
		});

		it("completes the quest once the ancestral tree is planted", async () => {
			vi.spyOn(Homes, "getOfPlayer").mockResolvedValue({ id: 10 } as never);
			vi.spyOn(HomeGardenSlots, "getHighestPlantedId").mockResolvedValue(PlantId.ANCIENT_TREE);
			expect(await getStepsDone(QUEST_IDS.SEEDS)).toBe(10);
		});
	});

	describe("step completion notification", () => {
		it("announces the step even when its asynchronous log is not readable yet", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: false
			});
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepId: "successfulExpedition"
			});
			expect(response).toHaveLength(1);
			expect(response[0]).toMatchObject({
				quest: {
					questId: QUEST_IDS.EXPEDITION_TALISMANS,
					stepsDone: 3
				},
				update: QUEST_UPDATE_KINDS.PROGRESSED
			});
		});

		it.each([
			["meetVelanna", QUEST_UPDATE_KINDS.OBTAINED],
			["cloneTalisman", QUEST_UPDATE_KINDS.COMPLETED]
		] as const)("tells whether completing the step %s obtains or completes the quest", async (stepId, update) => {
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepId
			});
			expect((response[0] as QuestUpdatedPacket).update).toBe(update);
		});

		it("announces the step when its trace is already readable", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: false
			});
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepId: "anchorTalisman"
			});
			expect(response).toHaveLength(1);
			expect((response[0] as QuestUpdatedPacket).quest).toEqual({
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepsDone: 2
			});
		});

		it("announces nothing when a later step was already completed", async () => {
			mockTalismans({
				hasTalisman: true,
				hasCloneTalisman: true
			});
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepId: "successfulExpedition"
			});
			expect(response).toHaveLength(0);
		});
	});
});
