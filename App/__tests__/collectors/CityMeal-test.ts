import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { cityRowSubtitle } from "@/src/collectors/CityRowSubtitle";
import "@/src/translations/i18n";

const MEAL = {
	type: CITY_REACTION_KINDS.INN_MEAL, data: { energy: 700 }
} as ReactionCollectorReaction;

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

	it("warns a player already full of energy before they pay", () => {
		expect(cityRowSubtitle(MEAL, withEnergy(258))).toBe("Votre énergie est déjà au maximum");
	});

	it("tells what the meal is worth when the city does not say the energy", () => {
		expect(cityRowSubtitle(MEAL, undefined)).toMatch(/\+700 /u);
	});
});
