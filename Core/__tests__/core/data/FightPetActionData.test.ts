import {
	describe, expect, it
} from "vitest";
import {
	readdirSync, readFileSync
} from "fs";
import { resolve } from "path";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";

type FightPetActionData = {
	tags?: string[];
};

const fightPetActionsPath = resolve(__dirname, "../../../resources/fightPetActions");

const KNOWN_TAGS: string[] = Object.values(SmallEventConstants.FIGHT_PET.ACTION_TAGS);

// Base offer, plus one action above the unlock level and one for the classes with a bonus action
const MAX_OFFERED_ACTIONS = SmallEventConstants.FIGHT_PET.BASE_ACTION_AMOUNT + 2;

function readActions(): Map<string, FightPetActionData> {
	return new Map(readdirSync(fightPetActionsPath)
		.filter(file => file.endsWith(".json"))
		.map(file => [file.slice(0, -".json".length), JSON.parse(readFileSync(resolve(fightPetActionsPath, file), "utf8")) as FightPetActionData]));
}

function isCareful(action: FightPetActionData): boolean {
	return !action.tags?.includes(SmallEventConstants.FIGHT_PET.ACTION_TAGS.AGGRESSIVE);
}

describe("fight pet actions data", () => {
	const actions = readActions();

	it("only uses the known tags", () => {
		for (const [id, action] of actions) {
			for (const tag of action.tags ?? []) {
				expect(KNOWN_TAGS, `${id} has the unknown tag ${tag}`).toContain(tag);
			}
		}
	});

	it("keeps enough careful actions to fill the offer made to a frightened player", () => {
		expect([...actions.values()].filter(isCareful).length).toBeGreaterThanOrEqual(MAX_OFFERED_ACTIONS);
	});

	it("keeps careful the action of a player who does not choose", () => {
		const doNothing = actions.get("doNothing");

		expect(doNothing).toBeDefined();
		expect(doNothing && isCareful(doNothing)).toBe(true);
	});
});
