import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { cityReactionAvailable } from "@/src/collectors/CityReactionAvailability";
import { cityReactionLock } from "@/src/collectors/CityReactionLocks";
import { cityRowSubtitle } from "@/src/collectors/CityRowSubtitle";
import "@/src/translations/i18n";

const MEAL = {
	type: CITY_REACTION_KINDS.INN_MEAL,
	data: {
		energy: 700, price: 90
	}
} as ReactionCollectorReaction;
const ROOM = {
	type: CITY_REACTION_KINDS.INN_ROOM,
	data: {
		health: 20, price: 90
	}
} as ReactionCollectorReaction;
const DOCTOR = {
	type: CITY_REACTION_KINDS.DOCTOR, data: {}
} as ReactionCollectorReaction;
const NOW = Date.UTC(2026, 9, 15, 12);

function withEnergy(current: number): CityMobileSnapshot {
	return {
		energy: {
			current, max: 258
		}
	} as CityMobileSnapshot;
}

describe("meal at the inn", () => {
	it.each([[58, "200"], [250, "8"]])("promises a player at %s energy only the %s they can take", (current, gain) => {
		expect(cityRowSubtitle(MEAL, withEnergy(current))).toMatch(new RegExp(`\\+${gain} `, "u"));
	});

	it("cannot be paid for by a player already full of energy, its worth still in sight", () => {
		const full = withEnergy(258);
		expect(cityReactionAvailable(MEAL, full, NOW)).toBe(false);
		expect(cityReactionLock(MEAL, full, NOW)?.reason).toBe("Votre énergie est déjà au maximum");
		expect(cityRowSubtitle(MEAL, full)).toMatch(/\+700 /u);
	});

	it("still serves a player full of energy whom the meal cures", () => {
		const cured = {
			...withEnergy(258), affectionSheet: { remedies: [{ remedy: "meal" }] }
		} as CityMobileSnapshot;
		expect(cityReactionAvailable(MEAL, cured, NOW)).toBe(true);
	});

	it.each([
		[MEAL, {}],
		[ROOM, {}],
		[DOCTOR, { doctorPrice: 90 }]
	])("says how much money is missing before the press", (reaction, extra) => {
		const poor = {
			...withEnergy(10), ...extra, playerMoney: 60
		} as CityMobileSnapshot;
		expect(cityReactionAvailable(reaction, poor, NOW)).toBe(false);
		expect(cityReactionLock(reaction, poor, NOW)?.reason).toMatch(/^Il vous manque 30 /u);
		expect(cityReactionAvailable(reaction, {
			...poor, playerMoney: 90
		}, NOW)).toBe(true);
	});

	it("tells what the meal is worth when the city does not say the energy", () => {
		expect(cityRowSubtitle(MEAL, undefined)).toMatch(/\+700 /u);
	});
});
