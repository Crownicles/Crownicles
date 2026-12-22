import {
	afterEach, beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/smallEvents/doNothing";
import "../../src/packetHandlers/handlers/smallEvents/smallBad";
import { readFileSync } from "fs";
import { resolve } from "path";
import { ExpeditionConstants } from "../../../Lib/src/constants/ExpeditionConstants";
import { MapLocationConstants } from "../../../Lib/src/constants/MapLocationConstants";
import {
	Language, LANGUAGE
} from "../../../Lib/src/Language";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventDoNothingPacket } from "../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import {
	SmallEventBadIssue, SmallEventSmallBadPacket
} from "../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import { Scenery } from "../../../Lib/src/types/Biome";
import { Effect } from "../../../Lib/src/types/Effect";
import i18n from "../../src/translations/i18n";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../src/utils/SmallEventUtils";
import {
	dispatch, embedsOf, expectFullyTranslated, fakeCommand, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

const SCENERIES: Scenery[] = [
	...Object.values(ExpeditionConstants.EXPEDITION_LOCATION_TYPES)
		.filter(biome => biome !== ExpeditionConstants.EXPEDITION_LOCATION_TYPES.CAVE),
	MapLocationConstants.SETTLEMENT_SCENERY
];

const FIRST_TEXT = 0;
const LAST_TEXT = 0.999;

type TranslationNode = { [key: string]: TranslationNode | string[] };

function translations(lng: Language, file: string): TranslationNode {
	return JSON.parse(readFileSync(resolve(__dirname, `../../../Lang/${lng}/${file}.json`), "utf8"));
}

/**
 * Path of each list of scenery texts: the key of the common text it completes, then its scenery
 */
function sceneryLists(node: TranslationNode, path: string[] = []): [string, string, string[]][] {
	return Object.entries(node).flatMap(([key, value]): [string, string, string[]][] => Array.isArray(value)
		? [[path.join("."), key, value]]
		: sceneryLists(value, [...path, key]));
}

async function told(packet: CrowniclesPacket, lng: Language = LANGUAGE.FRENCH): Promise<string> {
	const {
		interaction, context
	} = fakeCommand("Traveller", lng);
	await dispatch(context, packet);
	const message = singleMessage(interaction);
	expectFullyTranslated(message);
	const description = embedsOf(message)[0].description ?? "";
	expect(description).not.toMatch(/undefined|\{\{|\$t\(|smallEventsSceneries/u);
	return description;
}

beforeAll(() => {
	setupRendering();
});

afterEach(() => {
	vi.restoreAllMocks();
	setupRendering();
});

describe("getRandomSmallEventText", () => {
	it("keeps to the common texts without a scenery, or when the scenery has none of its own", () => {
		vi.spyOn(Math, "random").mockReturnValue(LAST_TEXT);
		const lastCommonText = i18n.tArray("smallEvents:end", { lng: LANGUAGE.FRENCH }).at(-1);

		expect(getRandomSmallEventText("smallEvents:end", LANGUAGE.FRENCH, undefined)).toBe(lastCommonText);
		expect(getRandomSmallEventText("smallEvents:end", LANGUAGE.FRENCH, SCENERIES)).toBe(lastCommonText);
	});

	it("draws among the common texts and those of every scenery of the place, but no other", () => {
		const lng = LANGUAGE.FRENCH;
		const expected = [
			...i18n.tArray("smallEvents:intro", { lng }),
			...i18n.tArray("smallEventsSceneries:intro.desert", { lng }),
			...i18n.tArray("smallEventsSceneries:intro.coast", { lng })
		];
		const drawn = expected.map((_text, index) => {
			vi.spyOn(Math, "random").mockReturnValue((index + 0.5) / expected.length);
			return getRandomSmallEventIntro(lng, ["desert", "coast"]);
		});

		expect(drawn).toEqual(expected);
	});

	it("picks the variant of the context, or the text shared by all of them", () => {
		const lng = LANGUAGE.FRENCH;
		const nothing = getRandomSmallEventText("smallEvents:petFood.outcomes.nothing", lng, undefined, { context: "female" });
		const failure = getRandomSmallEventText("smallEvents:petFood.outcomes.player_failed", lng, undefined, {
			context: "female", time: "5 minutes"
		});

		expect(nothing).toBe(i18n.t("smallEvents:petFood.outcomes.nothing_female", { lng }));
		expect(failure).toBe(i18n.t("smallEvents:petFood.outcomes.player_failed", {
			lng, time: "5 minutes"
		}));
	});

	it.each([
		[0, "zero"],
		[1, "one"],
		[2, "other"]
	])("completes the variant for %i tokens with the texts of the scenery", (count, variant) => {
		const lng = LANGUAGE.FRENCH;
		vi.spyOn(Math, "random").mockReturnValue(LAST_TEXT);
		const replacements = {
			count, playerLevel: 12, requiredLevel: 40
		};

		expect(getRandomSmallEventText("smallEvents:arenaVeteran.levelTooLow", lng, ["desert"], replacements))
			.toBe(i18n.tArray(`smallEventsSceneries:arenaVeteran.levelTooLow_${variant}.desert`, {
				lng, ...replacements
			}).at(-1));
	});

	it("reads a single text as a list of one", () => {
		expect(getRandomSmallEventText("smallEvents:lottery.end", LANGUAGE.FRENCH, SCENERIES))
			.toBe(i18n.t("smallEvents:lottery.end", { lng: LANGUAGE.FRENCH }));
	});
});

describe("scenery texts", () => {
	it.each(LANGUAGE.LANGUAGES)("complete an existing text of the small events, in a known scenery (%s)", lng => {
		const lists = sceneryLists(translations(lng, "smallEventsSceneries"));
		expect(lists.length).toBeGreaterThan(0);
		for (const [key, scenery, texts] of lists) {
			expect(i18n.exists(`smallEvents:${key}`, lng), key).toBe(true);
			expect(SCENERIES, key).toContain(scenery);
			expect(texts.length, key).toBeGreaterThan(0);
		}
	});

	it.each(LANGUAGE.LANGUAGES)("introduce the small events of every scenery in %s", lng => {
		vi.spyOn(Math, "random").mockReturnValue(LAST_TEXT);
		const intros = SCENERIES.map(scenery => getRandomSmallEventIntro(lng, [scenery]));

		expect(new Set(intros).size).toBe(SCENERIES.length);
		for (const intro of intros) {
			expect(intro).toMatch(/, $/u);
		}
	});
});

describe("small events told in a scenery", () => {
	const SMALL_EVENTS: CrowniclesPacket[] = [
		makePacket(SmallEventDoNothingPacket, {}),
		makePacket(SmallEventSmallBadPacket, {
			amount: 15, issue: SmallEventBadIssue.HEALTH
		}),
		makePacket(SmallEventSmallBadPacket, {
			amount: 60, issue: SmallEventBadIssue.MONEY
		}),
		makePacket(SmallEventSmallBadPacket, {
			amount: 90, issue: SmallEventBadIssue.TIME, effectId: Effect.SLEEPING.id
		}),
		makePacket(SmallEventSmallBadPacket, {
			amount: 90, issue: SmallEventBadIssue.TIME, effectId: Effect.OCCUPIED.id
		})
	];

	it.each(LANGUAGE.LANGUAGES)("change with the place in %s", async lng => {
		for (const packet of SMALL_EVENTS) {
			vi.spyOn(Math, "random").mockReturnValue(LAST_TEXT);
			const stories = [];
			for (const scenery of SCENERIES) {
				stories.push(await told(Object.assign(makePacket(packet.constructor as new () => CrowniclesPacket, packet), { sceneries: [scenery] }), lng));
			}
			expect(new Set(stories).size, JSON.stringify(packet)).toBe(SCENERIES.length);

			// The first texts are the common ones, wherever the player is
			vi.spyOn(Math, "random").mockReturnValue(FIRST_TEXT);
			expect(await told(Object.assign(makePacket(packet.constructor as new () => CrowniclesPacket, packet), { sceneries: ["desert"] }), lng))
				.toBe(await told(packet, lng));
		}
	});
});
