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
import "../../src/packetHandlers/handlers/smallEvents/altar";
import "../../src/packetHandlers/handlers/smallEvents/badPet";
import "../../src/packetHandlers/handlers/smallEvents/fightPet";
import "../../src/packetHandlers/handlers/smallEvents/interactOtherPlayers";
import "../../src/packetHandlers/handlers/smallEvents/lottery";
import "../../src/packetHandlers/handlers/smallEvents/petFood";
import "../../src/packetHandlers/handlers/smallEvents/reputation";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventAltarContributedPacket } from "../../../Lib/src/packets/smallEvents/SmallEventAltarPacket";
import { SmallEventBadPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventBadPetPacket";
import { SmallEventFightPetPacket } from "../../../Lib/src/packets/smallEvents/SmallEventFightPetPacket";
import {
	InteractOtherPlayerInteraction, SmallEventInteractOtherPlayersAcceptToGivePoorPacket, SmallEventInteractOtherPlayersPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import { SmallEventLotteryPoorPacket } from "../../../Lib/src/packets/smallEvents/SmallEventLotteryPacket";
import { SmallEventPetFoodPacket } from "../../../Lib/src/packets/smallEvents/SmallEventPetFoodPacket";
import { SmallEventReputationPacket } from "../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";
import { ReactionCollectorShopSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorShopSmallEvent";
import { ReactionCollectorEpicShopSmallEvent } from "../../../Lib/src/packets/interaction/ReactionCollectorEpicShopSmallEvent";
import {
	KARMA_PRICE_REACTIONS, KARMA_TIERS, KarmaPriceReaction, KarmaTier
} from "../../../Lib/src/constants/KarmaConstants";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { LANGUAGE } from "../../../Lib/src/Language";
import { SmallEventConstants } from "../../../Lib/src/constants/SmallEventConstants";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	getKarmaReputation, withKarmaTrend
} from "../../src/utils/KarmaDisplayUtils";
import {
	answeredClick, collectorPacket, dispatch, fakeCommand, mainItem, renderedText, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

afterEach(() => {
	vi.restoreAllMocks();
	setupRendering();
});

const UP = `${CrowniclesIcons.unitValues.karma} Votre karma s'améliore, `;
const DOWN = `${CrowniclesIcons.unitValues.karma} Votre karma se dégrade, `;

async function render(packet: CrowniclesPacket, lng: Parameters<typeof fakeCommand>[1] = "fr"): Promise<string> {
	const {
		interaction, context
	} = fakeCommand("Traveller", lng);
	await dispatch(context, packet);
	return renderedText(singleMessage(interaction));
}

/**
 * Text of the answer to the click of the player on a choice of the small event
 */
async function renderOutcome(packet: CrowniclesPacket): Promise<string> {
	const command = fakeCommand("Traveller");
	const {
		click, context
	} = answeredClick(command);
	await dispatch(context, packet);
	const message = singleMessage({ messages: [...command.interaction.messages, ...click.messages] });
	return renderedText(message);
}

/**
 * Outcomes of the small events whose choice can change the karma of the player
 */
const OUTCOMES: [string, (karma?: number, karmaTier?: KarmaTier) => CrowniclesPacket][] = [
	["altar", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventAltarContributedPacket, {
		amount: 100, blessingTriggered: false, blessingType: 0, newPoolAmount: 100, poolThreshold: 1000, bonusGems: 0, bonusItemGiven: false, badgeAwarded: false, karma, karmaTier
	})],
	["badPet", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventBadPetPacket, {
		loveLost: 0, interactionType: SmallEventConstants.BAD_PET.ACTION_IDS.PROTECT, petId: 1, sex: "m", karma, karmaTier
	})],
	["fightPet", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventFightPetPacket, {
		isSuccess: true, fightPetActionId: "shareSoup", isFemale: false, karma, karmaTier
	})],
	["petFood", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventPetFoodPacket, {
		outcome: SmallEventConstants.PET_FOOD.OUTCOMES.PLAYER_FAILED, foodType: SmallEventConstants.PET_FOOD.FOOD_TYPES.SOUP, loveChange: 0, timeLost: 10, petSex: "m", karma, karmaTier
	})],
	["lottery", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventLotteryPoorPacket, {
		karma, karmaTier
	})],
	["interactOtherPlayers", (karma, karmaTier): CrowniclesPacket => makePacket(SmallEventInteractOtherPlayersAcceptToGivePoorPacket, {
		karma, karmaTier
	})]
];

describe("karma changed by a small event", () => {
	it.each(OUTCOMES)("is shown by %s without its value, and only when it changed", async (_name, outcome) => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		const improved = await renderOutcome(outcome(4321, KARMA_TIERS.DISTRUSTED));
		expect(improved, "the karma has its own line").toContain(`\\n${UP}mais on reste un peu méfiant avec vous.`);
		expect(improved).not.toMatch(/4.?321/u);
		expect(await renderOutcome(outcome(-4321, KARMA_TIERS.WELL_KNOWN))).toContain(`${DOWN}mais on parle encore de vous en bien`);
		const unchanged = await renderOutcome(outcome());
		expect(unchanged).not.toContain(UP);
		expect(unchanged).not.toContain(DOWN);
	});
});

describe("reputation told with a change of karma", () => {
	/**
	 * A karma that worsens leaves the maximum, the only one of the legendary tier
	 */
	const REACHABLE = Object.values(KARMA_TIERS).flatMap(karmaTier => [1, -1].map(karma => ({
		karma, karmaTier
	})))
		.filter(({
			karma, karmaTier
		}) => karma > 0 || karmaTier !== KARMA_TIERS.LEGENDARY);

	it.each(Object.values(LANGUAGE.LANGUAGES))("has two texts for every reachable change in %s, each with its own opinion", lng => {
		const texts = new Set<string>();
		for (const change of REACHABLE) {
			for (const draw of [0, 0.999]) {
				vi.spyOn(Math, "random").mockReturnValue(draw);
				const line = withKarmaTrend("", change, lng);
				expect(line).not.toMatch(/karmaReputation|\{\{|undefined/u);
				texts.add(line);
			}
		}
		expect(texts.size).toBe(REACHABLE.length * 2);
	});

	it("only tells the trend when the reputation is missing", () => {
		expect(withKarmaTrend("Histoire.", { karma: 1 }, "fr")).toContain("Votre karma s'améliore.");
	});

	it("is empty when the karma did not change", () => {
		expect(getKarmaReputation({}, "fr")).toBe("");
		expect(withKarmaTrend("Histoire.", {}, "fr")).toBe("Histoire.");
	});
});

describe("karma of the others", () => {
	it.each([InteractOtherPlayerInteraction.GOOD_KARMA, InteractOtherPlayerInteraction.BAD_KARMA])("is told about the met player (%s)", async playerInteraction => {
		const text = await render(makePacket(SmallEventInteractOtherPlayersPacket, {
			keycloakId: "met-player",
			playerInteraction,
			data: {
				level: 10, classId: 1, weaponId: 0, armorId: 0, potionId: 0, objectId: 0, effectId: "none"
			}
		}));
		expect(text).toContain(CrowniclesIcons.smallEvents.interactOtherPlayers);
	});
});

describe("reputation small event", () => {
	it.each(Object.values(LANGUAGE.LANGUAGES))("tells every tier with three different stories in %s", async lng => {
		const stories = new Set<string>();
		for (const tier of Object.values(KARMA_TIERS)) {
			for (const draw of [0, 0.5, 0.999]) {
				// The intro is drawn first and always the same, so that only the stories can make two messages different
				vi.spyOn(Math, "random").mockReturnValueOnce(0)
					.mockReturnValue(draw);
				stories.add(await render(makePacket(SmallEventReputationPacket, { tier }), lng));
			}
		}
		expect(stories.size).toBe(Object.values(KARMA_TIERS).length * 3);
	});

	it("adds the stories of the scenery around the player", async () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		const packet = makePacket(SmallEventReputationPacket, { tier: KARMA_TIERS.BELOVED });

		expect(await render(packet)).not.toContain("bûcherons");
		expect(await render(Object.assign(packet, { sceneries: ["forest"] }))).toContain("bûcherons");
	});
});

describe("merchants who know the player", () => {
	const reactionTexts: Record<KarmaPriceReaction, RegExp> = {
		[KARMA_PRICE_REACTIONS.DISCOUNT]: /le prix baisse avant même/u,
		[KARMA_PRICE_REACTIONS.MARKUP]: /une main se referme sur la caisse/u
	};
	const offer = {
		item: mainItem(ItemCategory.WEAPON, 1, {}), price: 100
	};

	it.each([
		["shop", (karmaReaction?: KarmaPriceReaction): ReactionCollectorShopSmallEvent => new ReactionCollectorShopSmallEvent({
			...offer, karmaReaction
		})],
		["epicItemShop", (karmaReaction?: KarmaPriceReaction): ReactionCollectorEpicShopSmallEvent => new ReactionCollectorEpicShopSmallEvent({
			...offer, tip: false, karmaReaction
		})]
	] as const)("explain the price they changed (%s)", async (_name, collector) => {
		vi.spyOn(Math, "random").mockReturnValue(0);
		for (const reaction of Object.values(KARMA_PRICE_REACTIONS)) {
			expect(await render(collectorPacket(collector(reaction)))).toMatch(reactionTexts[reaction]);
		}
		const neutral = await render(collectorPacket(collector()));
		for (const text of Object.values(reactionTexts)) {
			expect(neutral).not.toMatch(text);
		}
	});
});
