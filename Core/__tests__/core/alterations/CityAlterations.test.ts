import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import { REMEDY_SOURCES } from "../../../../Lib/src/constants/AffectionSheetConstants";
import { CityDataController } from "../../../src/data/City";
import { buildCityRestData } from "../../../src/core/report/ReportCityServiceAvailability";
import {
	AFFECTION_BLOCKING_FLAGS, BLOCKABLE_ACTIONS
} from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import {
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorApartmentClaimRentReaction,
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorGuildDomainNotaryReaction,
	ReactionCollectorInnRoomReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	buildCityAlterationData, findCityClosingAlteration, refuseCityReaction
} from "../../../src/core/alterations/CityAlterations";
import {
	buildPlayer, PlayerValues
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
const DATE = new Date(NOW);
const HOME = { owned: { level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } } };

function activity(effect: Effect): PlayerValues {
	return {
		effectId: effect.id,
		effectDuration: 120,
		effectEndDate: new Date(NOW + HOUR_MS)
	};
}

function affection(effect: Effect): PlayerValues {
	return {
		affectionId: effect.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + HOUR_MS),
		affectionLastsUntilTrigger: false
	};
}

const NOTARY_PURCHASES = [
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorGuildDomainNotaryReaction
];

describe("The alterations in the city", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe("findCityClosingAlteration", () => {
		it("opens the city without alteration", () => {
			expect(findCityClosingAlteration(buildPlayer(), DATE)).toBeNull();
		});

		it.each([
			Effect.HURT,
			Effect.DRUNK,
			Effect.SCARED,
			Effect.LOST
		])("leaves the city open during the affection %s", effect => {
			expect(findCityClosingAlteration(buildPlayer(affection(effect)), DATE)).toBeNull();
		});

		it.each([
			Effect.SLEEPING,
			Effect.JAILED,
			Effect.OCCUPIED,
			Effect.WORKING,
			Effect.FISHED,
			Effect.FEET_HURT
		])("closes the city during the activity %s", effect => {
			expect(findCityClosingAlteration(buildPlayer({
				...activity(effect),
				...affection(Effect.HURT)
			}), DATE)).toBe(effect);
		});

		it("keeps the city closed to a dead player", () => {
			expect(findCityClosingAlteration(buildPlayer(activity(Effect.DEAD)), DATE)).toBe(Effect.DEAD);
		});
	});

	describe("buildCityAlterationData", () => {
		it("tells nothing without an affection", async () => {
			expect(await buildCityAlterationData(buildPlayer(), DATE, { home: {} })).toEqual({});
		});

		it("tells nothing of a beneficial affection: there is nothing to heal", async () => {
			expect(await buildCityAlterationData(buildPlayer(affection(Effect.WELL_FED)), DATE, { home: {} })).toEqual({});
		});

		it("gives the sheet of the affection, without refusal when the notary still signs", async () => {
			const data = await buildCityAlterationData(buildPlayer(affection(Effect.HURT)), DATE, { home: {} });

			expect(data.affectionSheet?.affectionId).toBe(Effect.HURT.id);
			expect(data).not.toHaveProperty("notaryPurchaseRefusal");
		});

		it("tells the notary refuses the purchases of a drunk player", async () => {
			expect(await buildCityAlterationData(buildPlayer(affection(Effect.DRUNK)), DATE, { home: {} })).toEqual({
				affectionSheet: expect.objectContaining({ affectionId: Effect.DRUNK.id }),
				notaryPurchaseRefusal: {
					affectionId: Effect.DRUNK.id,
					refusal: {
						flag: AFFECTION_BLOCKING_FLAGS.IMPAIRED_JUDGEMENT,
						action: BLOCKABLE_ACTIONS.NOTARY_PURCHASE
					}
				}
			});
		});

		it("shows a free bed but no paid remedies to an indebted owner", async () => {
			const city = CityDataController.instance.getAllValues()[0];
			const player = buildPlayer({ ...affection(Effect.FREEZING), insideCity: true });
			vi.spyOn(player, "getDestinationId").mockReturnValue(city.maps[0]);
			const data = await buildCityAlterationData(player, DATE, { home: HOME, notaryDebt: { money: 1, debt: 2 } });
			expect(data.affectionSheet?.remedies.map(remedy => remedy.source)).toEqual(expect.arrayContaining([
				REMEDY_SOURCES.HOME_BED, REMEDY_SOURCES.FROZEN_INN
			]));
			const solvent = await buildCityAlterationData(player, DATE, { home: HOME });
			expect(solvent.affectionSheet?.remedies[0].source).toBe(REMEDY_SOURCES.HOME_OR_INN);
		});

		it("previews a cured player's actual gain without changing room power", () => {
			const city = CityDataController.instance.getAllValues().find(entry => entry.inns.some(inn => inn.id === "lordInn"));
			if (!city) {
				throw new Error("Missing lordInn");
			}
			const player = buildPlayer({ ...affection(Effect.SICK), health: 210 });
			vi.spyOn(player, "getMaxHealth").mockReturnValue(220);
			const data = buildCityRestData(player, city, { home: HOME, weaponEnchantmentId: null }, DATE);
			expect(data.homeBedHealthGain).toBe(1);
			expect(data.inns?.[0].rooms).toMatchObject([
				{ health: 14, healthGain: 10 }, { health: 35, healthGain: 10 }, { health: 60, healthGain: 10 }
			]);
			expect(data.nextMealAvailableAt).toBeUndefined();
		});

		it("keeps meal and bed cooldowns independent and allows catch-up sleep", async () => {
			const city = CityDataController.instance.getAllValues()[0];
			const lodging = { home: HOME, weaponEnchantmentId: null };
			const lastUse = { lastBedUsedAt: DATE, lastMealAt: DATE };
			const data = buildCityRestData(buildPlayer(lastUse), city, lodging, DATE);
			expect(data.nextBedAvailableAt).toBe(NOW + HomeConstants.BED_COOLDOWN_MS);
			expect(data.nextMealAvailableAt).toBe(NOW + PlayersConstants.MEAL_COOLDOWN);
			const tired = buildPlayer({ ...lastUse, ...affection(Effect.TIRED) });
			const rest = buildCityRestData(tired, city, lodging, DATE);
			expect(rest.catchUpSleepMinutes).toBeGreaterThan(0);
			expect(rest.nextBedAvailableAt).toBeUndefined();
			const sheet = await buildCityAlterationData(tired, DATE, { home: HOME, ...rest });
			expect(sheet.affectionSheet?.remedies[0]).not.toHaveProperty("availableAt");
		});
	});

	describe("refuseCityReaction", () => {
		async function refuses(values: PlayerValues, reactionType: string): Promise<CrowniclesPacket[] | false> {
			const response: CrowniclesPacket[] = [];
			return await refuseCityReaction(buildPlayer(values), reactionType, response) ? response : false;
		}

		it.each(NOTARY_PURCHASES)("refuses the purchase %s to a drunk player, telling why", async reaction => {
			const response = await refuses(affection(Effect.DRUNK), reaction.name);

			expect(response).toHaveLength(1);
			expect((response as CrowniclesPacket[])[0]).toBeInstanceOf(RequirementEffectPacket);
			expect((response as RequirementEffectPacket[])[0].affectionRefusal?.action).toBe(BLOCKABLE_ACTIONS.NOTARY_PURCHASE);
		});

		it.each(NOTARY_PURCHASES)("lets a sober player make the purchase %s", async reaction => {
			expect(await refuses(affection(Effect.HURT), reaction.name)).toBe(false);
		});

		it("lets a drunk player claim a rent and take a room", async () => {
			expect(await refuses(affection(Effect.DRUNK), ReactionCollectorApartmentClaimRentReaction.name)).toBe(false);
			expect(await refuses(affection(Effect.DRUNK), ReactionCollectorInnRoomReaction.name)).toBe(false);
		});
	});
});
