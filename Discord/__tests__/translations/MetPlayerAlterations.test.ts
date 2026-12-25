import {
	describe, expect, it
} from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { Effect } from "../../../Lib/src/types/Effect";
import { LANGUAGE } from "../../../Lib/src/Language";

const metAlterations = Object.values(Effect)
	.filter((effect): effect is Effect => effect instanceof Effect && (effect.isActivity() || effect.isAffection()))
	.map(effect => effect.id);

describe("texts of the alterations of the players met on the road", () => {
	it.each(LANGUAGE.LANGUAGES)("tells every activity and affection in %s", language => {
		const { interactOtherPlayers } = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/smallEvents.json`), "utf-8")) as {
			interactOtherPlayers: { effect: Record<string, string[]> };
		};

		expect(metAlterations.length).toBeGreaterThan(20);
		expect(metAlterations.filter(id => !interactOtherPlayers.effect[id]?.length)).toEqual([]);
	});
});
