import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { cityReactionAvailable } from "@/src/collectors/CityReactionAvailability";
import { cityReactionLock } from "@/src/collectors/CityReactionLocks";
import { cityRowEnd } from "@/src/collectors/CityRowEnd";

const NOW = Date.UTC(2026, 9, 15, 12);

const upgrade = {
	type: CITY_REACTION_KINDS.UPGRADE_HOME, data: {}
} as ReactionCollectorReaction;

function notary(manage: object): CityMobileSnapshot {
	return { home: { manage: {
		currentMoney: 12_849, upgradePrice: 19_800, ...manage
	} } } as CityMobileSnapshot;
}

describe("home purchases at the notary", () => {
	it("cannot be pressed when Core does not grant them, as it only sends the eligibility it grants", () => {
		expect(cityReactionAvailable(upgrade, notary({}), NOW)).toBe(false);
	});

	it("can be pressed once Core grants them", () => {
		expect(cityReactionAvailable(upgrade, notary({ canUpgrade: true }), NOW)).toBe(true);
	});
});

describe("enchantment of the day", () => {
	const enchant = {
		type: CITY_REACTION_KINDS.ENCHANT, data: {}
	} as ReactionCollectorReaction;
	const purse = (playerMoney: number, playerGems: number): CityMobileSnapshot => ({ enchanter: {
		enchantmentCost: {
			money: 4_000, gems: 6
		},
		playerMoney,
		playerGems
	} } as CityMobileSnapshot);

	it("is refused before the press, coins first then gems, instead of an offer said to have expired", () => {
		expect(cityReactionAvailable(enchant, purse(4_000, 6), NOW)).toBe(true);
		expect(cityReactionAvailable(enchant, purse(4_000, 3), NOW)).toBe(false);
		expect(cityReactionLock(enchant, purse(4_000, 3), NOW)?.reason).toMatch(/3/u);
		expect(cityReactionAvailable(enchant, purse(3_500, 3), NOW)).toBe(false);
		expect(cityReactionLock(enchant, purse(3_500, 3), NOW)?.reason).toMatch(/500/u);
	});
});

describe("inn meal", () => {
	const meal = {
		type: CITY_REACTION_KINDS.INN_MEAL, data: {}
	} as ReactionCollectorReaction;
	const servedAgainAt = NOW + 5 * 60_000;
	const inn = { innCooldowns: { mealAvailableAt: servedAgainAt } } as CityMobileSnapshot;

	it("stays locked until the time read by the screen reaches the end of the cooldown", () => {
		expect(cityReactionAvailable(meal, inn, NOW)).toBe(false);
		expect(cityReactionLock(meal, inn, NOW)?.reason).toMatch(/5/u);
		expect(cityReactionAvailable(meal, inn, servedAgainAt)).toBe(true);
	});
});

describe("apartment rent", () => {
	const claim = {
		type: CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT, data: { apartmentId: 7 }
	} as ReactionCollectorReaction;
	const owning = (isRented: boolean): CityMobileSnapshot => ({
		apartmentNotary: {
			ownedApartments: [
				{
					apartmentId: 7, mapLocationId: 23, accumulatedRent: 40, isRented, canClaim: false
				}
			],
			ownedCount: 1,
			accumulatedRent: 40
		}
	});

	it("tells a foothold earns nothing rather than asking to wait", () => {
		expect(cityReactionLock(claim, owning(false), NOW)?.reason).toMatch(/pied-à-terre tant que votre maison est ailleurs/);
	});

	it("tells a let apartment how much rent it still needs", () => {
		expect(cityReactionLock(claim, owning(true), NOW)?.reason).toMatch(/^40 .* il en faut 100 /);
	});

	it("shows the rent waiting on a let apartment's row alone, never on a foothold that cannot pay it", () => {
		expect(cityRowEnd(claim, owning(true))).toMatch(/^\+40 /);
		expect(cityRowEnd(claim, owning(false))).toBeUndefined();
	});
});
