import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import { readFileSync } from "fs";
import { resolve } from "path";
import { ReactionCollector } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorBigEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import { ReactionCollectorWitch } from "../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import { ReactionCollectorGobletsGame } from "../../../Lib/src/packets/interaction/ReactionCollectorGobletsGame";
import { ReactionCollectorLottery } from "../../../Lib/src/packets/interaction/ReactionCollectorLottery";
import { ReactionCollectorFightPet } from "../../../Lib/src/packets/interaction/ReactionCollectorFightPet";
import {
	ReactionCollectorBadPetReaction, ReactionCollectorBadPetSmallEvent
} from "../../../Lib/src/packets/interaction/ReactionCollectorBadPetSmallEvent";
import { ReactionCollectorPetFoodSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorPetFoodSmallEvent";
import { ReactionCollectorLimoges } from "../../../Lib/src/packets/interaction/ReactionCollectorLimoges";
import { ReactionCollectorCart } from "../../../Lib/src/packets/interaction/ReactionCollectorCart";
import { ReactionCollectorGoToPVEIsland } from "../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import { Effect } from "../../../Lib/src/types/Effect";
import {
	collectorPacket, componentsOf, dispatch, fakeCommand, RenderedMessage, renderedText, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

type FrenchTexts = Record<string, unknown>;

function frenchTexts(namespace: string): FrenchTexts {
	return JSON.parse(readFileSync(resolve(__dirname, `../../../Lang/fr/${namespace}.json`), "utf8")) as FrenchTexts;
}

const SMALL_EVENTS = frenchTexts("smallEvents") as {
	witch: { witchEventNames: Record<string, string> };
	gobletsGame: { goblets: Record<string, { description: string }> };
	lottery: { choices: Record<string, string> };
	fightPet: { fightPetActions: Record<string, { name: string }> };
	badPet: { choices: Record<string, string> };
	petFood: { choices: Record<string, string> };
	limoges: {
		questions: Record<string, string>; maskedQuestions: string[];
	};
	cart: { destinationHiddenByAffection: string[] };
	goToPVEIsland: { confirm: string };
};
const EVENTS = frenchTexts("events") as Record<string, { possibilities: Record<string, { text: string }> }>;
const CONFUSION_TEXTS = (frenchTexts("models") as { alterations: { maskedChoices: string[] } }).alterations.maskedChoices;

async function render(collector: ReactionCollector): Promise<RenderedMessage> {
	const {
		interaction, context
	} = fakeCommand("Confused");
	await dispatch(context, collectorPacket(collector));
	return singleMessage(interaction);
}

function occurrences(text: string, searched: string[]): number {
	return searched.reduce((count, search) => count + text.split(search).length - 1, 0);
}

function buttonEmojis(message: RenderedMessage): unknown[] {
	return componentsOf(message).map(button => (button as { emoji?: unknown }).emoji);
}

/**
 * Collectors whose choice labels the affection of the player masks, built readable or masked, with the labels the player reads
 */
const MASKABLE_COLLECTORS: [string, (masked: boolean) => ReactionCollector, string[]][] = [
	[
		"big event",
		masked => new ReactionCollectorBigEvent(1, [{ name: "cutTree" }, { name: "turnBack" }, { name: "end" }], undefined, { choicesMasked: masked }),
		[EVENTS["1"].possibilities.cutTree.text, EVENTS["1"].possibilities.turnBack.text]
	],
	[
		"witch",
		masked => new ReactionCollectorWitch([{ id: "bat" }, { id: "beer" }], masked),
		[SMALL_EVENTS.witch.witchEventNames.bat, SMALL_EVENTS.witch.witchEventNames.beer]
	],
	[
		"goblets game",
		masked => new ReactionCollectorGobletsGame(masked),
		Object.values(SMALL_EVENTS.gobletsGame.goblets).map(goblet => goblet.description)
	],
	[
		"lottery",
		masked => new ReactionCollectorLottery(masked),
		Object.values(SMALL_EVENTS.lottery.choices)
	],
	[
		"wild pet fight",
		masked => new ReactionCollectorFightPet(1, false, [{ actionId: "runAway" }, { actionId: "fistHit" }], masked),
		[SMALL_EVENTS.fightPet.fightPetActions.runAway.name, SMALL_EVENTS.fightPet.fightPetActions.fistHit.name]
	],
	[
		"capricious pet",
		masked => new ReactionCollectorBadPetSmallEvent({
			petId: 1, sex: "m"
		}, [Object.assign(new ReactionCollectorBadPetReaction(), { id: "plead" })], masked),
		[SMALL_EVENTS.badPet.choices.plead]
	],
	[
		"pet food",
		masked => new ReactionCollectorPetFoodSmallEvent("goodSmell", "m", masked),
		Object.values(SMALL_EVENTS.petFood.choices)
	]
];

beforeAll(() => {
	setupRendering();
});

describe("masked choices", () => {
	it("warns before the choices when a decision can be changed or a fight will be lost to fear", async () => {
		const text = renderedText(await render(new ReactionCollectorBigEvent(1, [{ name: "cutTree" }, { name: "end" }], undefined, {
			randomChoice: true, fleesFight: true
		})));
		expect(text).toContain("une autre action peut être choisie au hasard à la place de la vôtre.");
		expect(text).toContain("vous prendrez la fuite");
		expect(text.indexOf("vous prendrez la fuite")).toBeLessThan(text.indexOf(EVENTS["1"].possibilities.cutTree.text));
	});

	it.each(MASKABLE_COLLECTORS)("%s: the labels are replaced by a confusion text and the emojis kept", async (_name, collectorOf, labels) => {
		const readable = await render(collectorOf(false));
		const masked = await render(collectorOf(true));

		for (const label of labels) {
			expect(renderedText(readable)).toContain(label);
			expect(renderedText(masked)).not.toContain(label);
		}
		expect(occurrences(renderedText(readable), CONFUSION_TEXTS)).toBe(0);
		expect(occurrences(renderedText(masked), CONFUSION_TEXTS)).toBe(labels.length);
		expect(buttonEmojis(masked)).toEqual(buttonEmojis(readable));
	});

	it("limoges: the question is told as a question the player does not understand", async () => {
		const readable = await render(new ReactionCollectorLimoges("journeyInvitation"));
		const masked = await render(new ReactionCollectorLimoges("journeyInvitation", true));

		expect(renderedText(readable)).toContain(SMALL_EVENTS.limoges.questions.journeyInvitation);
		expect(renderedText(masked)).not.toContain(SMALL_EVENTS.limoges.questions.journeyInvitation);
		expect(occurrences(renderedText(masked), SMALL_EVENTS.limoges.maskedQuestions)).toBe(1);
		expect(buttonEmojis(masked)).toEqual(buttonEmojis(readable));
	});
});

describe("cart of a player who cannot know its destination", () => {
	beforeEach(() => {
		vi.spyOn(Math, "random").mockReturnValue(0);
	});

	it("tells that the player cannot place the destination the driver names, at the price of the cart", async () => {
		const message = await render(new ReactionCollectorCart({
			isDisplayed: false, hiddenByAffection: true
		}, 1234));

		const text = renderedText(message);
		expect(text).toContain(SMALL_EVENTS.cart.destinationHiddenByAffection[0].split("**")[0]);
		expect(text).toContain("1234");
	});
});

describe("boat to the island of a frightened player", () => {
	it("greys the button to board and tells the fear instead of asking", async () => {
		const message = await render(new ReactionCollectorGoToPVEIsland(2, 40, 100, Effect.SCARED.id));

		expect(componentsOf(message).map(button => [button.custom_id, button.disabled ?? false])).toEqual([["accept", true], ["refuse", false]]);
		expect(renderedText(message)).not.toContain(SMALL_EVENTS.goToPVEIsland.confirm.split(" ?")[0]);
	});

	it("lets a player without fear board", async () => {
		const message = await render(new ReactionCollectorGoToPVEIsland(2, 40, 100));

		expect(componentsOf(message).map(button => [button.custom_id, button.disabled ?? false])).toEqual([["accept", false], ["refuse", false]]);
	});
});
