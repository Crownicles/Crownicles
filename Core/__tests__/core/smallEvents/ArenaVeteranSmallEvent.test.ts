import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/arenaVeteran";
import { Maps } from "../../../src/core/maps/Maps";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { Materials } from "../../../src/core/database/game/models/Material";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { LogsQuestRequests } from "../../../src/core/database/logs/requests/LogsQuestRequests";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { notifyQuestStepCompleted } from "../../../src/core/quests/Quests";
import {
	getDuelObstacle, offerDuel
} from "../../../src/core/quests/VeilTalismanDuel";
import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import {
	VeilQuestStepId, VeilTalismanConstants
} from "../../../../Lib/src/constants/VeilTalismanConstants";
import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import { TokensConstants } from "../../../../Lib/src/constants/TokensConstants";
import {
	ARENA_VETERAN_INTERACTIONS, SmallEventArenaVeteranPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import {
	asPlayer, createTestPlayer, packetOf, packetsOf, runSmallEvent, TEST_NOW, TestPlayer, useSmallEventHarness
} from "./SmallEventHarness";

vi.mock("../../../src/core/quests/Quests", () => ({ notifyQuestStepCompleted: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../../../src/core/quests/VeilTalismanDuel", () => ({
	getDuelObstacle: vi.fn(), offerDuel: vi.fn()
}));

const STEPS = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN];
const LONG_AGO = new Date(2026, 1, 1);

type TestTalismans = {
	hasVeilTalisman: boolean;
	veilQuestStep: number;
	veilQuestStepDate: Date | null;
	save: ReturnType<typeof vi.fn>;
};

let talismans: TestTalismans;

function givenQuest(step: VeilQuestStepId, veilQuestStepDate: Date | null = LONG_AGO): void {
	talismans = {
		hasVeilTalisman: false, veilQuestStep: STEPS.indexOf(step), veilQuestStepDate, save: vi.fn().mockResolvedValue(undefined)
	};
	vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockResolvedValue(talismans as never);
}

/**
 * Encounters with Brann logged, the current one included
 */
function givenEncounters(count: number): void {
	vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount").mockResolvedValue(count);
}

async function meet(player: TestPlayer): Promise<SmallEventArenaVeteranPacket> {
	return packetOf((await runSmallEvent(smallEventFuncs, player)).response, SmallEventArenaVeteranPacket);
}

function isGuaranteed(player: TestPlayer): Promise<boolean> {
	return smallEventFuncs.isGuaranteed!(asPlayer(player));
}

describe("Brann, the arena veteran small event", () => {
	useSmallEventHarness();
	let player: TestPlayer;

	beforeEach(() => {
		player = createTestPlayer({ level: VeilTalismanConstants.MIN_LEVEL });
		vi.mocked(notifyQuestStepCompleted).mockClear();
		vi.mocked(offerDuel).mockReset();
		vi.mocked(getDuelObstacle).mockReset().mockReturnValue(null);
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue({} as never);
	});

	it("happens on the continent only", () => {
		expect(smallEventFuncs.canBeExecuted).toBe(Maps.isOnContinent);
	});

	describe("his story", () => {
		it("starts the quest with the first encounter, without entrusting anything", async () => {
			givenQuest("meetBrann", null);
			expect(await isGuaranteed(player)).toBe(false);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber: 1
			});
			expect([talismans.veilQuestStep, talismans.veilQuestStepDate]).toEqual([1, null]);
			expect(notifyQuestStepCompleted).toHaveBeenCalledWith(expect.any(Array), player, {
				questId: QUEST_IDS.VEIL_TALISMAN, stepId: "meetBrann"
			});
		});

		it("goes on with the second encounter", async () => {
			givenQuest("arenaFights", null);
			givenEncounters(VeilTalismanConstants.INTRO_ENCOUNTERS);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber: VeilTalismanConstants.INTRO_ENCOUNTERS
			});
			expect(talismans.veilQuestStepDate).toBeNull();
		});

		it("comforts a player whose level is too low with the tokens they can still hold", async () => {
			player.level = VeilTalismanConstants.MIN_LEVEL - 1;
			givenQuest("arenaFights", null);
			givenEncounters(3);
			expect(await isGuaranteed(player)).toBe(false);
			const tokens = ExpeditionConstants.TALISMAN_EVENT.LEVEL_TOO_LOW_TOKEN_COMPENSATION;
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW, levelTooLow: {
					playerLevel: player.level, tokens
				}
			});
			expect([player.tokens, talismans.veilQuestStepDate]).toEqual([tokens, null]);

			player.tokens = TokensConstants.MAX;
			expect((await meet(player)).levelTooLow?.tokens).toBe(0);
			expect(player.tokens).toBe(TokensConstants.MAX);
		});

		it("is guaranteed once told to a player with the level, and then entrusts the first task from now on", async () => {
			vi.spyOn(LogsQuestRequests, "countRankedFightsSince").mockResolvedValue(0);
			givenQuest("arenaFights", null);
			givenEncounters(VeilTalismanConstants.INTRO_ENCOUNTERS - 1);
			expect(await isGuaranteed(player)).toBe(false);
			givenEncounters(VeilTalismanConstants.INTRO_ENCOUNTERS);
			expect(await isGuaranteed(player)).toBe(true);

			givenEncounters(VeilTalismanConstants.INTRO_ENCOUNTERS + 1);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED,
				stepId: "arenaFights",
				objectives: [
					{
						done: 0, required: VeilTalismanConstants.RANKED_FIGHTS
					}
				]
			});
			expect([talismans.veilQuestStep, talismans.veilQuestStepDate]).toEqual([1, TEST_NOW]);
			expect(talismans.save).toHaveBeenCalledOnce();
			expect(notifyQuestStepCompleted).not.toHaveBeenCalled();
		});
	});

	describe("his tasks", () => {
		it("reminds the player of a task still to do, without changing the quest", async () => {
			vi.spyOn(LogsQuestRequests, "countRankedFightsSince").mockResolvedValue(VeilTalismanConstants.RANKED_FIGHTS - 1);
			givenQuest("arenaFights");
			expect(await isGuaranteed(player)).toBe(false);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.REMINDER,
				stepId: "arenaFights",
				objectives: [
					{
						done: VeilTalismanConstants.RANKED_FIGHTS - 1, required: VeilTalismanConstants.RANKED_FIGHTS
					}
				]
			});
			expect([talismans.veilQuestStep, talismans.veilQuestStepDate]).toEqual([1, LONG_AGO]);
		});

		it("validates a finished task and entrusts the next one in the same encounter", async () => {
			vi.spyOn(LogsQuestRequests, "countRankedFightsSince")
				.mockImplementation((_keycloakId, since) => Promise.resolve(since === LONG_AGO ? VeilTalismanConstants.RANKED_FIGHTS : 0));
			givenQuest("arenaFights");
			expect(await isGuaranteed(player)).toBe(true);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED,
				stepId: "weakenedFights",
				objectives: [
					{
						done: 0, required: VeilTalismanConstants.WEAKENED_FIGHTS
					}
				]
			});
			expect([talismans.veilQuestStep, talismans.veilQuestStepDate]).toEqual([2, TEST_NOW]);
		});

		it.each(["veilWeave", "crystals"] as const)("takes the materials of %s once, all together", async step => {
			const materials = VeilTalismanConstants.MATERIALS[step];
			vi.spyOn(LogsQuestRequests, "countDifferentBossesBeatenSince").mockResolvedValue(0);
			const consume = vi.spyOn(Materials, "consumeMaterials").mockResolvedValue(true);
			const owned = vi.spyOn(Materials, "getPlayerMaterials").mockResolvedValue(materials.map(material => ({ ...material })) as never);
			givenQuest(step);
			expect(await isGuaranteed(player)).toBe(true);
			expect((await meet(player)).interaction).toBe(ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED);
			expect(consume).toHaveBeenCalledExactlyOnceWith(player.id, materials);

			// One material is missing: nothing is taken
			consume.mockClear();
			owned.mockResolvedValue(materials.slice(1).map(material => ({ ...material })) as never);
			givenQuest(step);
			expect(await isGuaranteed(player)).toBe(false);
			expect((await meet(player)).interaction).toBe(ARENA_VETERAN_INTERACTIONS.REMINDER);
			expect(consume).not.toHaveBeenCalled();
		});

		it("does not validate a task whose materials were spent in the meantime", async () => {
			vi.spyOn(Materials, "consumeMaterials").mockResolvedValue(false);
			vi.spyOn(Materials, "getPlayerMaterials").mockResolvedValue(VeilTalismanConstants.MATERIALS.veilWeave.map(material => ({ ...material })) as never);
			givenQuest("veilWeave");
			expect((await meet(player)).interaction).toBe(ARENA_VETERAN_INTERACTIONS.REMINDER);
			expect(talismans.veilQuestStep).toBe(STEPS.indexOf("veilWeave"));
		});

		it("takes no material for a task that is only counted", async () => {
			const consume = vi.spyOn(Materials, "consumeMaterials");
			vi.spyOn(Materials, "getPlayerMaterials").mockResolvedValue([]);
			vi.spyOn(LogsQuestRequests, "countDifferentBossesBeatenSince").mockResolvedValue(VeilTalismanConstants.ISLAND_BOSSES);
			givenQuest("islandBosses");
			expect((await meet(player)).stepId).toBe("crystals");
			expect(consume).not.toHaveBeenCalled();
		});

		it("sends the player back to the royal blacksmith while the crystals are not set", async () => {
			givenQuest("royalSetting");
			expect(await isGuaranteed(player)).toBe(false);
			expect(await meet(player)).toEqual({
				interaction: ARENA_VETERAN_INTERACTIONS.REMINDER, stepId: "royalSetting"
			});
		});
	});

	describe("the duel", () => {
		it("guarantees an encounter as soon as the step starts, then once a day until it is won", async () => {
			const lastDay = new Date(TEST_NOW.valueOf() - VeilTalismanConstants.DUEL_GUARANTEE_DELAY_MS);
			let encounters: Date[] = [];
			vi.spyOn(LogsReadRequests, "getSmallEventEncounterCount")
				.mockImplementation((_keycloakId, _name, since) => Promise.resolve(encounters.filter(date => !since || date >= since).length));
			const minute = 60_000;

			// Met today, but before the royal blacksmith set the crystals
			const stepStart = new Date(TEST_NOW.valueOf() - minute);
			givenQuest("duel", stepStart);
			encounters = [new Date(stepStart.valueOf() - minute)];
			expect(await isGuaranteed(player)).toBe(true);

			// Met since: refused, lost, or too tired to fight
			encounters = [stepStart];
			expect(await isGuaranteed(player)).toBe(false);
			givenQuest("duel", LONG_AGO);
			encounters = [LONG_AGO, lastDay];
			expect(await isGuaranteed(player)).toBe(false);
			encounters = [LONG_AGO, new Date(lastDay.valueOf() - minute)];
			expect(await isGuaranteed(player)).toBe(true);
		});

		it.each([
			["introduces the rival at the first encounter since the duel is due", 1, false],
			["does not introduce him again afterwards", 2, true]
		])("is offered when the player can fight: %s", async (_name, encounters, rivalIntroduced) => {
			givenQuest("duel");
			givenEncounters(encounters);
			const { response } = await runSmallEvent(smallEventFuncs, player);
			expect(packetsOf(response, SmallEventArenaVeteranPacket)).toEqual([]);
			expect(offerDuel).toHaveBeenCalledExactlyOnceWith(player, expect.objectContaining({ response }), rivalIntroduced);
			expect(LogsReadRequests.getSmallEventEncounterCount)
				.toHaveBeenCalledWith(player.keycloakId, VeilTalismanConstants.SMALL_EVENT_NAME, LONG_AGO);
		});

		it("waits for a player who cannot fight", async () => {
			vi.mocked(getDuelObstacle).mockReturnValue(ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED);
			givenQuest("duel");
			givenEncounters(0);
			expect(await isGuaranteed(player)).toBe(false);
			expect(await meet(player)).toEqual({ interaction: ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED });
			expect(offerDuel).not.toHaveBeenCalled();
		});
	});

	it("only gives advice once the player has the talisman, or finished the quest", async () => {
		givenQuest("duel");
		talismans.hasVeilTalisman = true;
		expect(await isGuaranteed(player)).toBe(false);
		expect(await meet(player)).toEqual({ interaction: ARENA_VETERAN_INTERACTIONS.ADVICE });

		talismans.hasVeilTalisman = false;
		talismans.veilQuestStep = STEPS.length;
		expect(await isGuaranteed(player)).toBe(false);
		expect(await meet(player)).toEqual({ interaction: ARENA_VETERAN_INTERACTIONS.ADVICE });
	});
});
