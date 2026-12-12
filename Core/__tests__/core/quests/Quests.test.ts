import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	getObtainedQuestsProgress, notifyQuestStepCompleted, notifyQuestStepOfBigEvent, notifyRowanEncounter
} from "../../../src/core/quests/Quests";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { LogsQuestRequests } from "../../../src/core/database/logs/requests/LogsQuestRequests";
import { PlantId } from "../../../../Lib/src/constants/PlantConstants";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { Homes } from "../../../src/core/database/game/models/Home";
import { HomeGardenSlots } from "../../../src/core/database/game/models/HomeGardenSlot";

const player = {
	id: 1,
	keycloakId: "keycloak",
	guildId: null
} as never;

const {
	ROWAN_SMALL_EVENT, ROWAN_EVENT_ID, GUIDE_EVENT_ID, LESSONS
} = QuestConstants.SEALED_LETTER;

/**
 * Encounters logged for each small event, none for the others
 */
function mockEncounters(encounters: Partial<Record<string, number>>): void {
	vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockImplementation((_keycloakId, name) => Promise.resolve(encounters[name] ?? 0));
}

/**
 * Big events the player played, by id
 */
function mockPlayedEvents(eventIds: number[]): void {
	vi.spyOn(LogsReadRequests, "getLastEventDate").mockImplementation((_keycloakId, eventId) => Promise.resolve(eventIds.includes(eventId) ? new Date() : null));
}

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
		mockEncounters({});
		mockPlayedEvents([]);
		vi.spyOn(LogsReadRequests, "countSuccessfulExpeditions").mockResolvedValue(0);
		vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(0);
		vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(false);
		vi.spyOn(LogsQuestRequests, "countPveFights").mockResolvedValue(0);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
	});

	it("only returns the quests whose first step is completed", async () => {
		expect(await getObtainedQuestsProgress(player)).toEqual([]);

		mockEncounters({ [SmallEventConstants.EXPEDITION_ADVICE.SMALL_EVENT_NAME]: 1 });
		expect(await getObtainedQuestsProgress(player)).toEqual([
			{
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepsDone: 1
			}
		]);
	});

	describe("expedition talismans", () => {
		it("counts meeting Velanna as the first step", async () => {
			mockEncounters({ [SmallEventConstants.EXPEDITION_ADVICE.SMALL_EVENT_NAME]: 1 });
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
			expect(encounters).not.toHaveBeenCalledWith(expect.anything(), SmallEventConstants.EXPEDITION_ADVICE.SMALL_EVENT_NAME);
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

	describe("sealed letter", () => {
		it("opens with the event of Claire de Ville, for a newcomer who never met Sir Rowan on the roads", async () => {
			mockPlayedEvents([ROWAN_EVENT_ID]);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(1);
		});

		it("opens for a player who only met Sir Rowan on the roads, and counts his lessons", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: 1 });
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(1);
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(2);
		});

		it("keeps a guild the player left as a completed step", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(1);
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(true);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(4);
		});

		it("waits for the student of Sir Rowan after a fight on the island, then completes", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(1);
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(true);
			vi.spyOn(LogsQuestRequests, "countPveFights").mockResolvedValue(2);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(5);
			mockPlayedEvents([GUIDE_EVENT_ID]);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(QuestConstants.STEPS[QUEST_IDS.SEALED_LETTER].length);
		});

		it("does not open for a veteran who never met Sir Rowan, whatever else they did", async () => {
			vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(10);
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(true);
			vi.spyOn(LogsQuestRequests, "countPveFights").mockResolvedValue(30);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBeUndefined();
		});

		it("counts a step done out of order once the previous ones are", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(true);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(2);
			vi.spyOn(LogsQuestRequests, "countInitiatedRankedFightWins").mockResolvedValue(1);
			expect(await getStepsDone(QUEST_IDS.SEALED_LETTER)).toBe(4);
		});

		it("announces the progress a step unlocks, the steps done earlier out of order included", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockResolvedValue(true);
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.SEALED_LETTER,
				stepId: "winPvp"
			});
			expect(response.map(packet => (packet as QuestUpdatedPacket).quest)).toEqual([
				{
					questId: QUEST_IDS.SEALED_LETTER, stepsDone: 4
				}
			]);
		});

		it("announces nothing for a step done before the previous ones", async () => {
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepCompleted(response, player, {
				questId: QUEST_IDS.SEALED_LETTER,
				stepId: "joinGuild"
			});
			expect(response).toEqual([]);
		});

		it("announces the step of the events that tell its story, and of no other event", async () => {
			const response: CrowniclesPacket[] = [];
			await notifyQuestStepOfBigEvent(response, player, ROWAN_EVENT_ID);
			await notifyQuestStepOfBigEvent(response, player, 1);
			expect(response.map(packet => (packet as QuestUpdatedPacket).quest)).toEqual([
				{
					questId: QUEST_IDS.SEALED_LETTER, stepsDone: 1
				}
			]);
		});

		it("announces meeting Sir Rowan on the roads only to a player who did not meet him in Claire de Ville", async () => {
			const firstMeeting: CrowniclesPacket[] = [];
			await notifyRowanEncounter(firstMeeting, player, 1);
			expect(firstMeeting).toHaveLength(1);

			mockPlayedEvents([ROWAN_EVENT_ID]);
			const alreadyMet: CrowniclesPacket[] = [];
			await notifyRowanEncounter(alreadyMet, player, 1);
			expect(alreadyMet).toEqual([]);
		});

		it("announces the lessons at the third encounter only", async () => {
			mockEncounters({ [ROWAN_SMALL_EVENT]: LESSONS });
			const third: CrowniclesPacket[] = [];
			await notifyRowanEncounter(third, player, LESSONS);
			expect((third[0] as QuestUpdatedPacket).quest).toEqual({
				questId: QUEST_IDS.SEALED_LETTER, stepsDone: 2
			});

			const fourth: CrowniclesPacket[] = [];
			await notifyRowanEncounter(fourth, player, LESSONS + 1);
			expect(fourth).toEqual([]);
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
			expect((response[0] as QuestUpdatedPacket).quest).toEqual({
				questId: QUEST_IDS.EXPEDITION_TALISMANS,
				stepsDone: 3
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
