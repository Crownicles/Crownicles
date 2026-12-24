import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_REMEDIES, COOKED_REMEDIES, COOKED_REMEDY_AVAILABILITIES
} from "../../../../Lib/src/constants/AlterationConstants";
import { REMEDY_SOURCES } from "../../../../Lib/src/constants/AffectionSheetConstants";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { CityDataController } from "../../../src/data/City";
import { applyOutcomeFightConsequencesUnderLock } from "../../../src/data/events/OutcomeFight";
import {
	crowniclesInstance, setCrowniclesInstanceForTests
} from "../../../src/app";
import {
	buildAffectionSheet, getCookedRemedySource, snapshotAffection, tellFallenAffection
} from "../../../src/core/alterations/AffectionSheet";
import { getCookedRemedyLocation } from "../../../src/core/alterations/CookedRemedies";
import {
	buildPlayer, PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../database/models/PlayerRowFixture";

// The sheet asks where to find the cooked remedies, which reads the inventory and the recipes: none known here
vi.mock("../../../src/core/alterations/CookedRemedies", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/alterations/CookedRemedies")>(),
	getCookedRemedyLocation: vi.fn((_player: unknown, remedy: string) => Promise.resolve({
		remedy, potionId: 0, availability: "recipeUnknown"
	}))
}));

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;
const CITY_MAP_ID = 4;

function affection(effect: Effect, endOffset = HOUR_MS): PlayerValues {
	return {
		affectionId: effect.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: false
	};
}

function inCityWithInn(inside = true): PlayerValues {
	vi.spyOn(CityDataController.instance, "getCityByMapId").mockImplementation(mapId => (mapId === CITY_MAP_ID ? { inns: [{}] } : undefined) as never);
	return { insideCity: inside };
}

function sheetOf(values: PlayerValues): ReturnType<typeof buildAffectionSheet> {
	const player = buildPlayer(values);
	vi.spyOn(player, "getDestinationId").mockReturnValue(CITY_MAP_ID);
	return buildAffectionSheet(player, new Date(NOW));
}

describe("damage in a fight outcome", () => {
	const harness = setupPlayerRowHarness();

	it("reports the actual damage in the journal without a second affection notice", async () => {
		harness.row = {
			...harness.row, health: 50, affectionId: Effect.HURT.id, affectionEndDate: new Date(Date.now() + HOUR_MS)
		};
		vi.spyOn(RandomUtils, "variationInt").mockReturnValue(0);
		const response: CrowniclesPacket[] = [];
		const result = await applyOutcomeFightConsequencesUnderLock({ health: -17 }, harness.caller(), response);

		expect(result.health).toBe(-26);
		expect(result.extraDamage).toEqual({ affectionId: Effect.HURT.id, amount: 9 });
		expect(harness.row.health).toBe(24);
		expect(response).toEqual([]);
		vi.restoreAllMocks();
	});
});

describe("The sheet of an affection", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		vi.spyOn(CityDataController.instance, "getCityByMapId").mockReturnValue(undefined);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("has no sheet without an affection", async () => {
		expect(await sheetOf({})).toBeNull();
	});

	it("stops warning about the ration after the first one was eaten", async () => {
		const hungry = affection(Effect.STARVING);
		expect((await sheetOf(hungry))?.effects).toContain("hungry");
		expect((await sheetOf({ ...hungry, rationEatenAt: new Date(NOW) }))?.effects).toEqual(["spreadHealthLossRatio"]);
	});

	it("tells what the affection does, until when, and its natural end", async () => {
		expect(await sheetOf(affection(Effect.DRUNK))).toEqual({
			affectionId: Effect.DRUNK.id,
			endTime: NOW + HOUR_MS,
			effects: ["randomBigEventChoiceChance", "impairedJudgement"],
			remedies: [
				{
					remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.ANY_INN
				},
				{
					remedy: ALTERATION_REMEDIES.SLEEP, source: REMEDY_SOURCES.SLEEP
				},
				{
					remedy: COOKED_REMEDIES.MOON_INFUSION, source: REMEDY_SOURCES.RECIPE_UNKNOWN
				}
			]
		});
	});

	it.each([
		[Effect.SCARED, "fearful"],
		[Effect.LOST, "disoriented"],
		[Effect.DRUNK, "impairedJudgement"]
	])("no longer announces the refusals of %s once it only waits for its trigger", async (effect, refusal) => {
		const lasting = affection(effect);
		expect((await sheetOf(lasting))?.effects).toContain(refusal);

		const waiting = await sheetOf({
			...lasting, affectionEndDate: new Date(NOW - 1), affectionLastsUntilTrigger: true
		});

		expect(waiting?.affectionId).toBe(effect.id);
		expect(waiting?.effects).not.toContain(refusal);
	});

	it("finds a cooked remedy in the inventory, or to cook when its recipe is known", async () => {
		vi.mocked(getCookedRemedyLocation)
			.mockResolvedValueOnce({
				remedy: COOKED_REMEDIES.MOON_INFUSION, potionId: 0, availability: COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY
			})
			.mockResolvedValueOnce({
				remedy: COOKED_REMEDIES.HERBAL_TEA, potionId: 0, availability: COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN
			});

		expect((await sheetOf(affection(Effect.DRUNK)))?.remedies.at(-1)).toEqual({
			remedy: COOKED_REMEDIES.MOON_INFUSION, source: REMEDY_SOURCES.INVENTORY
		});
		expect((await sheetOf(affection(Effect.SICK)))?.remedies.at(-1)).toEqual({
			remedy: COOKED_REMEDIES.HERBAL_TEA, source: REMEDY_SOURCES.RECIPE_KNOWN
		});
	});

	it("tells that a known recipe needs a home with a furnace", async () => {
		vi.mocked(getCookedRemedyLocation).mockResolvedValueOnce({
			remedy: COOKED_REMEDIES.HERBAL_TEA, potionId: 0, availability: COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN_WITHOUT_FURNACE
		});

		expect((await sheetOf(affection(Effect.SICK)))?.remedies.at(-1)).toEqual({
			remedy: COOKED_REMEDIES.HERBAL_TEA, source: REMEDY_SOURCES.RECIPE_KNOWN_WITHOUT_FURNACE
		});
	});

	it("tells the cooking level teaching the recipe of a cooked remedy the player does not know yet", async () => {
		vi.mocked(getCookedRemedyLocation).mockResolvedValueOnce({
			remedy: COOKED_REMEDIES.MOON_INFUSION, potionId: 0, availability: COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN, learnedAtCookingLevel: 11
		});

		expect((await sheetOf(affection(Effect.DRUNK)))?.remedies.at(-1)).toEqual({
			remedy: COOKED_REMEDIES.MOON_INFUSION, source: REMEDY_SOURCES.RECIPE_AT_COOKING_LEVEL, cookingLevel: 11
		});
	});

	it.each([
		[COOKED_REMEDIES.HOT_SOUP, 100, REMEDY_SOURCES.RECIPE_MERCHANTS, undefined],
		[COOKED_REMEDIES.HEALING_BALM, 102, REMEDY_SOURCES.RECIPE_PROGRESSION, { requiredLevel: 10, requiredMissions: 15 }]
	] as const)("points to both adventure unlocks for %s", async (remedy, potionId, source, progression) => {
		vi.mocked(getCookedRemedyLocation).mockResolvedValueOnce({
			remedy, potionId, availability: COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN
		});
		expect(await getCookedRemedySource(buildPlayer({}), remedy)).toEqual({ source, progression });
	});

	it("finds the bed and the meal at the inn of the city the player stays in", async () => {
		const sheet = await sheetOf({
			...affection(Effect.FREEZING),
			...inCityWithInn()
		});

		expect(sheet?.remedies.slice(0, 2)).toEqual([
			{
				remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN
			},
			{
				remedy: ALTERATION_REMEDIES.MEAL, source: REMEDY_SOURCES.CITY_INN
			}
		]);
	});

	it("does not count a city the player only travels to", async () => {
		const sheet = await sheetOf({
			...affection(Effect.HURT),
			...inCityWithInn(false)
		});

		expect(sheet?.remedies).toEqual([
			{
				remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.ANY_INN
			},
			{
				remedy: COOKED_REMEDIES.HEALING_BALM, source: REMEDY_SOURCES.RECIPE_UNKNOWN
			}
		]);
	});

	it("does not send a hungry traveller home for an inn meal", async () => {
		const sheet = await sheetOf(affection(Effect.STARVING));
		expect(sheet?.remedies[0]).toEqual({
			remedy: ALTERATION_REMEDIES.MEAL, source: REMEDY_SOURCES.ANY_INN_MEAL
		});
	});

	it("does not send to the inn of a city without one, nor of an unknown place", async () => {
		vi.spyOn(CityDataController.instance, "getCityByMapId").mockReturnValue({ inns: [] } as never);
		const sheetWithoutInn = await sheetOf({
			...affection(Effect.HURT),
			insideCity: true
		});
		vi.spyOn(CityDataController.instance, "getCityByMapId").mockReturnValue(undefined);
		const sheetOutsideCities = await sheetOf({
			...affection(Effect.HURT),
			insideCity: true
		});

		expect(sheetWithoutInn?.remedies[0].source).toBe(REMEDY_SOURCES.ANY_INN);
		expect(sheetOutsideCities?.remedies[0].source).toBe(REMEDY_SOURCES.ANY_INN);
	});

	it("does not look for a city without a destination", async () => {
		vi.spyOn(CityDataController.instance, "getCityByMapId").mockReturnValue({ inns: [{}] } as never);
		const player = buildPlayer({
			...affection(Effect.HURT),
			insideCity: true
		});
		vi.spyOn(player, "getDestinationId").mockReturnValue(null);

		expect((await buildAffectionSheet(player, new Date(NOW)))?.remedies[0].source).toBe(REMEDY_SOURCES.ANY_INN);
	});

	it("tells when the bed and the meal can be taken again", async () => {
		const sheet = await sheetOf({
			...affection(Effect.FREEZING),
			lastBedUsedAt: new Date(NOW - HOUR_MS),
			lastMealAt: new Date(NOW - HOUR_MS)
		});

		expect(sheet?.remedies[0].availableAt).toBe(NOW - HOUR_MS + HomeConstants.BED_COOLDOWN_MS);
		expect(sheet?.remedies[1].availableAt).toBe(NOW - HOUR_MS + PlayersConstants.MEAL_COOLDOWN);
	});

	it("does not tell a cooldown already over", async () => {
		const sheet = await sheetOf({
			...affection(Effect.FREEZING),
			lastBedUsedAt: new Date(NOW - HomeConstants.BED_COOLDOWN_MS),
			lastMealAt: new Date(NOW - PlayersConstants.MEAL_COOLDOWN)
		});

		expect(sheet?.remedies[0]).not.toHaveProperty("availableAt");
		expect(sheet?.remedies[1]).not.toHaveProperty("availableAt");
	});

	it("adds the care of the guild to a guild member only", async () => {
		const withGuild = await sheetOf({
			...affection(Effect.LOST),
			guildId: 3
		});
		const withoutGuild = await sheetOf(affection(Effect.LOST));

		expect(withGuild?.remedies).toEqual([
			{
				remedy: ALTERATION_REMEDIES.CITY_ARRIVAL, source: REMEDY_SOURCES.CITY_ARRIVAL
			},
			{
				remedy: ALTERATION_REMEDIES.GUILD_BONUS, source: REMEDY_SOURCES.GUILD_BONUS
			}
		]);
		expect(withoutGuild?.remedies.map(remedy => remedy.remedy)).toEqual([ALTERATION_REMEDIES.CITY_ARRIVAL]);
	});

	it("includes only an outstanding trigger, even before time is up", async () => {
		const lost = affection(Effect.LOST);
		expect((await sheetOf({ ...lost, affectionLastsUntilTrigger: true }))?.pendingTrigger).toBe(Effect.LOST.minimumDurationTrigger);
		expect((await sheetOf(lost))?.pendingTrigger).toBeUndefined();
	});

	it("keeps the sheet of an affection waiting for its trigger, its time being over", async () => {
		const sheet = await sheetOf({
			...affection(Effect.SCARED, -HOUR_MS),
			affectionLastsUntilTrigger: true
		});

		expect(sheet).toMatchObject({
			affectionId: Effect.SCARED.id,
			pendingTrigger: Effect.SCARED.minimumDurationTrigger,
			endTime: NOW - HOUR_MS,
			effects: ["fearful"]
		});
	});

	describe("tellFallenAffection", () => {
		it("tells the sheet of the affection that fell", async () => {
			const player = buildPlayer(affection(Effect.SICK));
			const response: CrowniclesPacket[] = [];

			await tellFallenAffection(player, Effect.SICK, response, null);

			expect(response).toHaveLength(1);
			expect(response[0]).toBeInstanceOf(PlayerAffectionFallenPacket);
			expect((response[0] as PlayerAffectionFallenPacket).previousAffectionId).toBeUndefined();
			expect(response[0]).toMatchObject({
				keycloakId: player.keycloakId,
				sheet: {
					affectionId: Effect.SICK.id,
					effects: ["healingMultiplier"]
				}
			});
		});

		it("embeds the actual fusion in the fight result without sending a separate notice", async ({ onTestFinished }) => {
			const instance = crowniclesInstance;
			onTestFinished(() => setCrowniclesInstanceForTests(instance));
			useLogsDatabase({
				logAlterationEnd: vi.fn().mockResolvedValue(undefined),
				logAlteration: vi.fn().mockResolvedValue(undefined)
			});
			const response: CrowniclesPacket[] = [];
			const player = buildPlayer(affection(Effect.HURT));
			vi.spyOn(player, "save").mockResolvedValue(player);

			const result = await applyOutcomeFightConsequencesUnderLock({ effect: Effect.SICK.id }, player, response);

			expect(response).toEqual([]);
			expect(result.affectionNotice).toMatchObject({
				previousAffectionId: Effect.HURT.id,
				sheet: { affectionId: Effect.INFECTED_WOUND.id }
			});
		});

		it("keeps the travel pause separate from the new affection", async () => {
			const player = buildPlayer({
				...affection(Effect.SICK),
				effectId: Effect.SLEEPING.id,
				effectEndDate: new Date(NOW + HOUR_MS)
			});
			const response: CrowniclesPacket[] = [];
			await tellFallenAffection(player, Effect.SICK, response, null);
			expect(response[0]).toMatchObject({
				activity: { id: Effect.SLEEPING.id, endTime: NOW + HOUR_MS },
				sheet: { affectionId: Effect.SICK.id }
			});
		});

		it("does not announce the same affection unless its end moved later", async () => {
			const player = buildPlayer(affection(Effect.SICK));
			const response: CrowniclesPacket[] = [];
			const previous = snapshotAffection(player);
			await tellFallenAffection(player, Effect.SICK, response, previous);
			player.affectionEndDate = new Date(NOW + HOUR_MS / 2);
			await tellFallenAffection(player, Effect.SICK, response, previous);
			expect(response).toEqual([]);
		});

		it("tells nothing when the affection did not stay", async () => {
			const response: CrowniclesPacket[] = [];

			await tellFallenAffection(buildPlayer(), Effect.SICK, response, null);

			expect(response).toEqual([]);
		});

		it("tells nothing for an activity", async () => {
			const response: CrowniclesPacket[] = [];

			await tellFallenAffection(buildPlayer(affection(Effect.SICK)), Effect.OCCUPIED, response, null);

			expect(response).toEqual([]);
		});
	});
});
