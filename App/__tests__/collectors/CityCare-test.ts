import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	debtRepayment, needsCare
} from "@/src/collectors/CityCare";
import {
	careNavigation, groupCityEntries, remedyPlace
} from "@/src/collectors/CityMenuModel";
import { cityReactionAvailable } from "@/src/collectors/CityReactionAvailability";
import { cityReactionLock } from "@/src/collectors/CityReactionLocks";
import { cityRowEnd } from "@/src/collectors/CityRowEnd";

jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr", t: (key: string): string => key, tArray: (): string[] => []
} }));

const NOW = Date.UTC(2026, 11, 22, 12);
const INDEBTED = { notaryDebt: {
	debt: 320, money: 200
} } as CityMobileSnapshot;

function reaction(type: string): ReactionCollectorReaction {
	return {
		type, data: {}
	} as ReactionCollectorReaction;
}

function injured(snapshot: Partial<CityMobileSnapshot> = {}): CityMobileSnapshot {
	return {
		health: {
			current: 100, max: 100
		},
		affectionSheet: {
			affectionId: "injured",
			endTime: NOW + 60_000,
			effects: [],
			remedies: [
				{
					remedy: "bed", source: "cityInn", atHand: true
				}
			]
		},
		...snapshot
	} as CityMobileSnapshot;
}

describe("a debt at the notary", () => {
	it.each([
		CITY_REACTION_KINDS.INN_ROOM,
		CITY_REACTION_KINDS.DOCTOR,
		CITY_REACTION_KINDS.BLACKSMITH_UPGRADE,
		CITY_REACTION_KINDS.APARTMENT_BUY
	])("freezes what the player pays for: %s", type => {
		expect(cityReactionAvailable(reaction(type), INDEBTED, NOW)).toBe(false);
		expect(cityReactionLock(reaction(type), INDEBTED, NOW)?.reason).toBe("commands:report.city.frozen");
	});

	it("leaves what is free or paid by the guild", () => {
		expect(cityReactionAvailable(reaction(CITY_REACTION_KINDS.ENCHANTER_DISENCHANT), INDEBTED, NOW)).toBe(true);
		expect(cityReactionAvailable(reaction(CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY), INDEBTED, NOW)).toBe(true);
	});

	it("is repaid with every coin carried when it is not enough to settle it", () => {
		expect(debtRepayment({
			debt: 320, money: 200
		})).toEqual({
			amount: 200, remaining: 120
		});
		expect(cityRowEnd(reaction(CITY_REACTION_KINDS.NOTARY_REPAY_DEBT), INDEBTED)).toBeTruthy();
		expect(cityReactionAvailable(reaction(CITY_REACTION_KINDS.NOTARY_REPAY_DEBT), { notaryDebt: {
			debt: 320, money: 0
		} } as CityMobileSnapshot, NOW)).toBe(false);
	});

	it("opens the notary even where he has nothing to sell", () => {
		const { groups } = groupCityEntries([], { notaryDebt: INDEBTED.notaryDebt });
		expect(groups.housing).toEqual([expect.objectContaining({ view: "notary" })]);
	});
});

describe("care in the city", () => {
	it("lets a player in full health sleep when their bed cures them", () => {
		const bed = reaction(CITY_REACTION_KINDS.HOME_BED);
		expect(cityReactionAvailable(bed, injured(), NOW)).toBe(true);
		expect(cityReactionAvailable(bed, injured({ affectionSheet: undefined }), NOW)).toBe(false);
		expect(cityReactionAvailable(bed, injured({
			affectionSheet: undefined, catchUpSleepMinutes: 90
		}), NOW)).toBe(true);
	});

	it("comes first among the services, and only when something needs treating", () => {
		expect(needsCare(injured())).toBe(true);
		expect(needsCare({} as CityMobileSnapshot)).toBe(false);
		const { groups } = groupCityEntries([], {
			care: injured(), innIds: ["goldenInn"]
		});
		expect(groups.services.map(item => item.kind === "navigation" && item.view)).toEqual(["care", "inn"]);
	});

	it("sends an indebted player to their own bed, not to an inn that would refuse them", () => {
		const inns = [{ innId: "goldenInn" }];
		const home = { owned: { hasBed: true } } as CityMobileSnapshot["home"];
		expect(careNavigation(injured({
			inns, home
		}))).toHaveLength(2);
		expect(careNavigation(injured({
			inns, home, ...INDEBTED
		}))).toEqual([expect.objectContaining({ view: "homeBed" })]);
	});

	it("says how long before the bed can be used again, as the home does", () => {
		expect(careNavigation(injured({
			home: { owned: { hasBed: true } } as CityMobileSnapshot["home"], innCooldowns: { roomAvailableAt: 1_900_000_000_000 }
		}))).toEqual([
			expect.objectContaining({
				view: "homeBed", restsUntil: 1_900_000_000_000
			})
		]);
	});

	it("leads each remedy to where the city gives it: the player's own bed first, the inn for a meal", () => {
		const snapshot = injured({
			inns: [{ innId: "goldenInn" }], home: { owned: { hasBed: true } } as CityMobileSnapshot["home"]
		});
		expect(remedyPlace("bed", snapshot)).toMatchObject({ view: "homeBed" });
		expect(remedyPlace("bed", {
			...snapshot, home: undefined
		})).toMatchObject({ view: "inn" });
		expect(remedyPlace("meal", snapshot)).toMatchObject({
			view: "inn", innId: "goldenInn"
		});
		expect(remedyPlace("hotSoup", snapshot)).toBeUndefined();
	});

	it("leads nowhere when a debt closes the inn", () => {
		expect(remedyPlace("meal", injured({
			inns: [{ innId: "goldenInn" }], ...INDEBTED
		}))).toBeUndefined();
	});

	it("tells which purchase an affection keeps the notary from making", () => {
		const refused = injured({ notaryPurchaseRefusal: {
			affectionId: "drunk",
			refusal: {
				flag: "impairedJudgement", action: "notaryPurchase"
			}
		} });
		expect(cityReactionLock(reaction(CITY_REACTION_KINDS.BUY_HOME), refused, NOW)?.reason).toBe("error:alterationRefusals.impairedJudgement.notaryPurchase");
		expect(cityReactionAvailable(reaction(CITY_REACTION_KINDS.DOCTOR), refused, NOW)).toBe(true);
	});
});
