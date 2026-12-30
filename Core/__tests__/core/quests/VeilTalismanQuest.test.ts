import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	areObjectivesReached, getCurrentVeilStep, getVeilStepObjectives
} from "../../../src/core/quests/VeilTalismanQuest";
import { completeVeilStepUnderLock } from "../../../src/core/quests/VeilTalismanSteps";
import {
	getObtainedQuestsProgress, getQuestProgress
} from "../../../src/core/quests/Quests";
import { Materials } from "../../../src/core/database/game/models/Material";
import {
	PlayerTalismans, PlayerTalismansManager
} from "../../../src/core/database/game/models/PlayerTalismans";
import { LogsQuestRequests } from "../../../src/core/database/logs/requests/LogsQuestRequests";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { Homes } from "../../../src/core/database/game/models/Home";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	QUEST_IDS, QUEST_UPDATE_KINDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import {
	VeilQuestStepId, VeilTalismanConstants
} from "../../../../Lib/src/constants/VeilTalismanConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { PlayerSkyObservations } from "../../../src/core/database/game/models/PlayerSkyObservation";
import { PlayerSpecialItems } from "../../../src/core/database/game/models/PlayerSpecialItem";

const STEPS = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN];
const ENTRUSTED_AT = new Date(2026, 10, 14);
const player = {
	id: 1, keycloakId: "keycloak", guildId: null, level: 60, cookingLevel: 1
} as never;

type TestTalismans = PlayerTalismans & { save: ReturnType<typeof vi.fn> };

function atStep(step: VeilQuestStepId, veilQuestStepDate: Date | null = ENTRUSTED_AT): TestTalismans {
	const talismans = {
		veilQuestStep: STEPS.indexOf(step), veilQuestStepDate, hasVeilTalisman: false, save: vi.fn().mockResolvedValue(undefined)
	} as unknown as TestTalismans;
	vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockResolvedValue(talismans);
	return talismans;
}

function mockMaterials(owned: Record<number, number>): void {
	vi.spyOn(Materials, "getPlayerMaterials").mockResolvedValue(Object.entries(owned).map(([materialId, quantity]) => ({
		materialId: Number(materialId), quantity
	})) as never);
}

describe("veil talisman quest", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	describe("objectives", () => {
		it("counts the ranked fights started since Brann entrusted the step, without going over what he asks", async () => {
			const count = vi.spyOn(LogsQuestRequests, "countRankedFightsSince").mockResolvedValue(9);
			expect(await getVeilStepObjectives(player, atStep("arenaFights"))).toEqual([{ done: 9, required: VeilTalismanConstants.RANKED_FIGHTS }]);
			expect(count).toHaveBeenCalledWith("keycloak", ENTRUSTED_AT);

			count.mockResolvedValue(400);
			expect(await getVeilStepObjectives(player, atStep("arenaFights"))).toEqual([
				{
					done: VeilTalismanConstants.RANKED_FIGHTS, required: VeilTalismanConstants.RANKED_FIGHTS
				}
			]);
		});

		it("only counts the fights started with an affection for the weakened fights", async () => {
			const count = vi.spyOn(LogsQuestRequests, "countRankedFightsSince").mockResolvedValue(1);
			expect(await getVeilStepObjectives(player, atStep("weakenedFights"))).toEqual([{ done: 1, required: VeilTalismanConstants.WEAKENED_FIGHTS }]);
			expect(count).toHaveBeenCalledWith("keycloak", ENTRUSTED_AT, true);
		});

		it("counts the different bosses beaten since the step was entrusted", async () => {
			const count = vi.spyOn(LogsQuestRequests, "countDifferentBossesBeatenSince").mockResolvedValue(2);
			expect(await getVeilStepObjectives(player, atStep("islandBosses"))).toEqual([{ done: 2, required: VeilTalismanConstants.ISLAND_BOSSES }]);
			expect(count).toHaveBeenCalledWith("keycloak", ENTRUSTED_AT);
		});

		it("compares each material owned with what Brann asks", async () => {
			const [silk, linen, silver] = VeilTalismanConstants.MATERIALS.veilWeave;
			mockMaterials({
				[silk.materialId]: silk.quantity + 3, [linen.materialId]: 1
			});
			expect(await getVeilStepObjectives(player, atStep("veilWeave"))).toEqual([
				{
					materialId: silk.materialId, done: silk.quantity, required: silk.quantity
				},
				{
					materialId: linen.materialId, done: 1, required: linen.quantity
				},
				{
					materialId: silver.materialId, done: 0, required: silver.quantity
				}
			]);
			expect((await getVeilStepObjectives(player, atStep("crystals")))?.map(({ materialId }) => materialId))
				.toEqual(VeilTalismanConstants.MATERIALS.crystals.map(({ materialId }) => materialId));
		});

		it("has nothing to count before the step is entrusted, for the setting and the duel, and once the quest is over", async () => {
			expect(await getVeilStepObjectives(player, atStep("arenaFights", null))).toBeUndefined();
			expect(await getVeilStepObjectives(player, atStep("royalSetting"))).toBeUndefined();
			expect(await getVeilStepObjectives(player, atStep("duel"))).toBeUndefined();
			const over = {
				veilQuestStep: STEPS.length, veilQuestStepDate: ENTRUSTED_AT
			};
			expect(getCurrentVeilStep(over)).toBeUndefined();
			expect(await getVeilStepObjectives(player, over)).toBeUndefined();
		});

		it("is only reached when every objective is", () => {
			expect(areObjectivesReached([{ done: 3, required: 3 }, { done: 4, required: 4 }])).toBe(true);
			expect(areObjectivesReached([{ done: 3, required: 3 }, { done: 3, required: 4 }])).toBe(false);
			expect(areObjectivesReached(undefined)).toBe(false);
		});

	});

	describe("completing a step", () => {
		async function complete(talismans: TestTalismans): Promise<QuestUpdatedPacket[]> {
			const response: CrowniclesPacket[] = [];
			await completeVeilStepUnderLock(player, talismans, response);
			return response as QuestUpdatedPacket[];
		}

		it("obtains the quest by meeting Brann, who entrusts the next step later", async () => {
			const talismans = atStep("meetBrann", null);
			const [packet] = await complete(talismans);
			expect([talismans.veilQuestStep, talismans.veilQuestStepDate, talismans.hasVeilTalisman]).toEqual([1, null, false]);
			expect(talismans.save).toHaveBeenCalledOnce();
			expect(packet).toMatchObject({
				quest: {
					questId: QUEST_IDS.VEIL_TALISMAN, stepsDone: 1
				},
				update: QUEST_UPDATE_KINDS.OBTAINED
			});
		});

		it("counts the next step from now on", async () => {
			vi.useFakeTimers({ toFake: ["Date"] });
			const now = new Date(2026, 11, 1);
			vi.setSystemTime(now);
			const talismans = atStep("arenaFights");
			const [packet] = await complete(talismans);
			vi.useRealTimers();
			expect([getCurrentVeilStep(talismans), talismans.veilQuestStepDate, talismans.hasVeilTalisman]).toEqual(["weakenedFights", now, false]);
			expect(packet).toMatchObject({
				quest: { stepsDone: 2 }, update: QUEST_UPDATE_KINDS.PROGRESSED
			});
		});

		it("gives the talisman with the last step, and does nothing once the quest is over", async () => {
			const talismans = atStep("duel");
			const [packet] = await complete(talismans);
			expect([talismans.veilQuestStep, talismans.hasVeilTalisman]).toEqual([STEPS.length, true]);
			expect(packet.update).toBe(QUEST_UPDATE_KINDS.COMPLETED);

			expect(await complete(talismans)).toEqual([]);
			expect(talismans.veilQuestStep).toBe(STEPS.length);
			expect(talismans.save).toHaveBeenCalledOnce();
		});
	});

	describe("quest page", () => {
		beforeEach(() => {
			vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockResolvedValue(0);
			vi.spyOn(LogsReadRequests, "getLastEventDate").mockResolvedValue(null);
			vi.spyOn(LogsReadRequests, "countSuccessfulExpeditions").mockResolvedValue(0);
			vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(0);
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(false);
			vi.spyOn(LogsQuestRequests, "countPveFights").mockResolvedValue(0);
			vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
			vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([]);
			vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({ getCampaignBlob: () => "0" } as never);
			vi.spyOn(PlayerSkyObservations, "getOfPlayer").mockResolvedValue([]);
			vi.spyOn(PlayerSpecialItems, "has").mockResolvedValue(false);
		});

		it("shows how far the player is in the current step", async () => {
			vi.spyOn(LogsQuestRequests, "countRankedFightsSince").mockResolvedValue(4);
			atStep("arenaFights");
			expect(await getObtainedQuestsProgress(player)).toEqual([
				{
					questId: QUEST_IDS.VEIL_TALISMAN, stepsDone: 1, currentStepObjectives: [
						{
							done: 4, required: VeilTalismanConstants.RANKED_FIGHTS
						}
					]
				}
			]);
		});

		it("only shows the steps when the current one has nothing to count", async () => {
			atStep("royalSetting");
			expect(await getObtainedQuestsProgress(player)).toEqual([
				{
					questId: QUEST_IDS.VEIL_TALISMAN, stepsDone: STEPS.indexOf("royalSetting")
				}
			]);
			expect(await getQuestProgress(player, QUEST_IDS.VEIL_TALISMAN)).toBe(STEPS.indexOf("royalSetting"));
		});
	});
});
