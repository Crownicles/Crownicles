import {
	afterEach, beforeAll, describe, expect, it, vi
} from "vitest";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import {
	FightAlteration, FightAlterationDataController, FightAlterationFunc
} from "../../../../../src/data/FightAlteration";
import type { FightController } from "../../../../../src/core/fights/FightController";
import { FightConstants } from "../../../../../../Lib/src/constants/FightConstants";
import { FightAlterationState } from "../../../../../../Lib/src/types/FightAlterationResult";
import unBlind from "../../../../../src/core/fights/actions/interfaces/pets/unBlind";
import { fixFightRandomness } from "../FightRandomness";
import { fightActionById } from "../../FightTestData";
import { TestFighter } from "../players/TestFighter";

const NO_FIGHT = null as unknown as FightController;
const LONGEST_ALTERATION = 10;

// These do not end with a turn of the alteration: the breath of the fighter comes back, the allies stay until the end of the fight
const ENDLESS_ALTERATIONS: string[] = [
	FightAlterations.OUT_OF_BREATH,
	FightAlterations.ALLIES_ARE_PRESENT
];
const ENDING_ALTERATIONS = Object.values(FightAlterations).filter(id => !ENDLESS_ALTERATIONS.includes(id));

const uses = new Map<string, FightAlterationFunc>();

function alterationById(id: string): FightAlteration {
	const alteration = FightAlterationDataController.instance.getById(id);
	if (!alteration) {
		throw new Error(`Unknown alteration ${id}`);
	}
	return alteration;
}

function newFighter(): TestFighter {
	return new TestFighter({
		level: 50, attack: 150, defense: 100, speed: 80, breath: 4
	});
}

function statsOf(fighter: TestFighter): Record<"attack" | "defense" | "speed", number> {
	return {
		attack: fighter.getAttack(), defense: fighter.getDefense(), speed: fighter.getSpeed()
	};
}

/**
 * Make the fighter suffer from the alteration for one turn
 */
function sufferTurn(fighter: TestFighter, id: string): FightAlterationState {
	fighter.alterationTurn++;
	return uses.get(id)!(fighter, alterationById(id), newFighter(), 5, NO_FIGHT).state;
}

describe("stats of a fighter once an alteration is over", () => {
	beforeAll(async () => {
		for (const id of ENDING_ALTERATIONS) {
			uses.set(id, (await import(`../../../../../src/core/fights/actions/interfaces/alterations/${id}.ts`)).default);
		}
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each(ENDING_ALTERATIONS)("are back to what they were after %s", id => {
		fixFightRandomness({ bool: false });
		const fighter = newFighter();
		const before = statsOf(fighter);
		fighter.newAlteration(alterationById(id));

		let state = sufferTurn(fighter, id);
		for (let turn = 1; turn < LONGEST_ALTERATION && state !== FightAlterationState.STOP; turn++) {
			if (turn >= 4) {
				fixFightRandomness({
					bool: true, mathRandom: 0
				});
			}
			state = sufferTurn(fighter, id);
		}

		expect(state).toBe(FightAlterationState.STOP);
		expect(statsOf(fighter)).toEqual(before);
	});

	it("are back to what they were when a fire attack thaws the fighter", () => {
		fixFightRandomness({ bool: false });
		const fighter = newFighter();
		const before = statsOf(fighter);
		fighter.newAlteration(alterationById(FightAlterations.FROZEN));
		sufferTurn(fighter, FightAlterations.FROZEN);
		expect(fighter.getSpeed()).toBeLessThan(before.speed);

		fighter.fightActionsHistory = [fightActionById(FightConstants.FIGHT_ACTIONS.PLAYER.FIRE_ATTACK)];

		expect(sufferTurn(fighter, FightAlterations.FROZEN)).toBe(FightAlterationState.STOP);
		expect(statsOf(fighter)).toEqual(before);
	});

	it("are back to what they were when a pet cures the blindness", async () => {
		fixFightRandomness({ bool: false });
		const fighter = newFighter();
		const before = statsOf(fighter);
		fighter.newAlteration(alterationById(FightAlterations.BLIND));
		sufferTurn(fighter, FightAlterations.BLIND);
		expect(fighter.getSpeed()).toBeLessThan(before.speed);

		await unBlind(fighter, newFighter(), 5, NO_FIGHT);

		expect(statsOf(fighter)).toEqual(before);
	});
});
