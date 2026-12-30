import {
	afterEach, beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import "../../src/packetHandlers/handlers/smallEvents/arenaVeteran";
import { makePacket } from "../../../Lib/src/packets/CrowniclesPacket";
import {
	ARENA_VETERAN_DUEL_OUTCOMES, ARENA_VETERAN_INTERACTIONS, ArenaVeteranDuelOutcome, SmallEventArenaVeteranDuelPacket, SmallEventArenaVeteranPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import { ReactionCollectorArenaVeteranDuel } from "../../../Lib/src/packets/interaction/ReactionCollectorArenaVeteranDuel";
import {
	QUEST_IDS, QuestConstants
} from "../../../Lib/src/constants/QuestConstants";
import { VeilTalismanConstants } from "../../../Lib/src/constants/VeilTalismanConstants";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { Effect } from "../../../Lib/src/types/Effect";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { FIGHT_STARTING_STATE_OUTCOMES } from "../../../Lib/src/types/FightAffection";
import {
	Language, LANGUAGE
} from "../../../Lib/src/Language";
import {
	collectorPacket, componentsOf, dispatch, embedsOf, expectFullyTranslated, fakeClick, fakeCommand, RenderedMessage, renderedText, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

afterEach(() => {
	vi.restoreAllMocks();
	setupRendering();
});

/**
 * As many draws as the most varied meeting has stories: every one of them is rendered
 */
const DRAWS = Array.from({ length: 10 }, (_, index) => (index + 0.5) / 10);

async function meet(packet: SmallEventArenaVeteranPacket, lng: Language = LANGUAGE.FRENCH): Promise<RenderedMessage> {
	const {
		interaction, context
	} = fakeCommand("Traveller", lng);
	await dispatch(context, makePacket(SmallEventArenaVeteranPacket, packet));
	const message = singleMessage(interaction);
	expect(message.method).toBe("editReply");
	expect(embedsOf(message)[0].description?.startsWith(CrowniclesIcons.smallEvents[VeilTalismanConstants.SMALL_EVENT_NAME])).toBe(true);
	return message;
}

const MATERIAL_OBJECTIVES = VeilTalismanConstants.MATERIALS.veilWeave.map(({
	materialId, quantity
}) => ({
	materialId, done: 1, required: quantity
}));

/**
 * Every meeting with Brann but the offer of the duel
 */
const MEETINGS: SmallEventArenaVeteranPacket[] = [
	...[1, 2].map(introNumber => ({
		interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber
	})),
	...[0, 1, 2].map(tokens => ({
		interaction: ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW, levelTooLow: {
			playerLevel: 12, tokens
		}
	})),
	...QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN].slice(1, -1).flatMap(stepId => [
		{
			interaction: ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED, stepId, objectives: MATERIAL_OBJECTIVES
		},
		{
			interaction: ARENA_VETERAN_INTERACTIONS.REMINDER, stepId
		}
	]),
	{ interaction: ARENA_VETERAN_INTERACTIONS.DUEL_FEAR },
	{ interaction: ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED },
	{ interaction: ARENA_VETERAN_INTERACTIONS.ADVICE }
];

describe("Brann, the arena veteran", () => {
	it.each(LANGUAGE.LANGUAGES)("is fully told in %s", async lng => {
		for (const meeting of MEETINGS) {
			for (const draw of DRAWS) {
				vi.spyOn(Math, "random").mockReturnValue(draw);
				const message = await meet(meeting, lng);
				expectFullyTranslated(message);
				expect(renderedText(message), JSON.stringify(meeting)).not.toMatch(/undefined|\{\{|\$t\(/u);
			}
		}
	});

	it("tells the two parts of his story in order", async () => {
		const [first, second] = await Promise.all([1, 2].map(introNumber => meet({
			interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber
		})));
		expect(renderedText(first)).toContain("Il s'appelle Brann.");
		expect(renderedText(second)).toContain("il termine son histoire");
	});

	it("gives the level he asks and the tokens he offers", async () => {
		const text = renderedText(await meet({
			interaction: ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW, levelTooLow: {
				playerLevel: 12, tokens: 1
			}
		}));
		expect(text).toContain("niveau 12");
		expect(text).toContain(`**niveau ${VeilTalismanConstants.MIN_LEVEL}**`);
		expect(text).toContain(`**1** ${CrowniclesIcons.unitValues.token}`);
	});

	it("keeps the task and its reason in the reminders of a scenery", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		const text = renderedText(await meet({
			interaction: ARENA_VETERAN_INTERACTIONS.REMINDER, stepId: "crystals", sceneries: ["desert"]
		}));
		expect(text).toContain("Brann a tendu une toile entre deux piquets");
		expect(text).toContain("*Sans ces cristaux, le voile ne cache rien.*");
	});

	it("lists the materials he asks for with those already owned", async () => {
		const text = renderedText(await meet({
			interaction: ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED, stepId: "veilWeave", objectives: MATERIAL_OBJECTIVES
		}));
		expect(text).toContain("Maille de soie : **1/4**");
		expect(text).toContain("Fil de lin : **1/15**");
	});

	it("reminds the task in progress and how far it is", async () => {
		const text = renderedText(await meet({
			interaction: ARENA_VETERAN_INTERACTIONS.REMINDER, stepId: "arenaFights", objectives: [
				{
					done: 9, required: 15
				}
			]
		}));
		expect(text).toContain("**Lancer des combats classés**");
		expect(text).toContain("Avancement : **9/15**");
		expect(text).toContain("*Sorren ne laisse aucun répit : il vous faut l'habitude de l'arène.*");
	});
});

describe("duel against the rival of Brann", () => {
	async function offerDuel(rivalIntroduced: boolean, lng: Language = LANGUAGE.FRENCH, alreadyWounded = false): Promise<RenderedMessage> {
		const {
			interaction, context
		} = fakeCommand("Traveller", lng);
		await dispatch(context, collectorPacket(new ReactionCollectorArenaVeteranDuel({
			monsterId: VeilTalismanConstants.RIVAL_MONSTER_ID, monsterLevel: 72, energy: {
				current: 300, max: 500
			}, affection: {
				affectionId: Effect.INJURED.id,
				startingState: {
					alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.BLEEDING, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
				},
				backgroundEffects: []
			}, rivalIntroduced, alreadyWounded
		})));
		return singleMessage(interaction);
	}

	it("presents the rival and the energy left, with a button to fight and one to refuse", async () => {
		const message = await offerDuel(false);
		const text = renderedText(message);
		expect(text).toContain(`${CrowniclesIcons.monsters.sorren} **Sorren**, niveau **72**`);
		expect(text).toContain("**300 / 500**");
		expect(text).toContain("Un duelliste froid et rapide");
		expect(text).toContain("**Gravement blessé** : vous commencerez le combat en train de saigner");
		expect(text).not.toMatch(/undefined|\{\{|\$t\(|&#/u);
		expect(componentsOf(message)).toHaveLength(2);
	});

	it.each(LANGUAGE.LANGUAGES)("introduces the rival only once in %s", async lng => {
		const introduction = renderedText(await offerDuel(false, lng));
		const rematches = new Set<string>();
		for (const draw of DRAWS) {
			vi.spyOn(Math, "random").mockReturnValue(draw);
			const message = await offerDuel(true, lng);
			expectFullyTranslated(message);
			rematches.add(renderedText(message));
		}
		expect(rematches.size).toBeGreaterThan(1);
		expect(rematches).not.toContain(introduction);
	});

	it.each(LANGUAGE.LANGUAGES)("does not wound a player who already is in %s", async lng => {
		for (const rivalIntroduced of [false, true]) {
			for (const draw of DRAWS) {
				vi.spyOn(Math, "random").mockReturnValue(draw);
				const wounded = await offerDuel(rivalIntroduced, lng, true);
				expectFullyTranslated(wounded);
				expect(renderedText(wounded)).not.toBe(renderedText(await offerDuel(rivalIntroduced, lng)));
			}
		}
	});

	async function endDuel(outcome: ArenaVeteranDuelOutcome, clicked: boolean): Promise<{
		command: RenderedMessage[]; click: RenderedMessage[];
	}> {
		const {
			interaction, context
		} = fakeCommand("Traveller");
		const click = fakeClick(interaction.user, "refuse");
		await dispatch(clicked
			? {
				...context, discord: {
					...context.discord!, buttonInteraction: click.id
				}
			}
			: context, makePacket(SmallEventArenaVeteranDuelPacket, { outcome }));
		return {
			command: interaction.messages, click: click.messages
		};
	}

	it("does not always tell the same defeat, nor the same refusal", async () => {
		for (const outcome of [ARENA_VETERAN_DUEL_OUTCOMES.LOST, ARENA_VETERAN_DUEL_OUTCOMES.REFUSED]) {
			const stories = new Set<string>();
			for (const draw of DRAWS) {
				vi.spyOn(Math, "random").mockReturnValue(draw);
				const { command: [message] } = await endDuel(outcome, false);
				expectFullyTranslated(message);
				stories.add(renderedText(message));
			}
			expect(stories.size, outcome).toBeGreaterThan(1);
		}
	});

	it("tells the end of the fight after its last message", async () => {
		const won = await endDuel(ARENA_VETERAN_DUEL_OUTCOMES.WON, false);
		expect(won.command).toHaveLength(1);
		expect(won.command[0].method).toBe("channel.send");
		expect(renderedText(won.command[0])).toContain("**Talisman du Voile**");

		const lost = await endDuel(ARENA_VETERAN_DUEL_OUTCOMES.LOST, false);
		expect(renderedText(lost.command[0])).toContain("une revanche");
	});

	it("answers a refusal, and a player who let the offer expire", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		const unanswered = await endDuel(ARENA_VETERAN_DUEL_OUTCOMES.REFUSED, false);
		expect(unanswered.command.map(({ method }) => method)).toEqual(["followUp"]);
		const refused = await endDuel(ARENA_VETERAN_DUEL_OUTCOMES.REFUSED, true);
		const [answer] = [...refused.click, ...refused.command];
		expect(renderedText(answer)).toContain("ce ne sera pas pour cette fois");
	});
});
