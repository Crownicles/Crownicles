import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import heatMudAttack from "../../../../../src/core/fights/actions/interfaces/monsters/heatMudAttack";
import mudShotAttack from "../../../../../src/core/fights/actions/interfaces/monsters/mudShotAttack";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import { FightActionFunc } from "../../../../../src/data/FightAction";
import { FightActionResult } from "../../../../../../Lib/src/types/FightActionResult";
import { FightActionStatus } from "../../../../../../Lib/src/types/FightActionStatus";
import { FightConstants } from "../../../../../../Lib/src/constants/FightConstants";
import {
	fightActionById, fightAlterationById
} from "../../FightTestData";
import { fixFightRandomness } from "../FightRandomness";
import { TestFighter } from "../players/TestFighter";

const HEAT_MUD = fightActionById(FightConstants.FIGHT_ACTIONS.MONSTER.HEAT_MUD_ATTACK);

// Neither a critical hit (under 5) nor a miss against a dirty opponent (from 5 to 14)
const ORDINARY_ROLL = 50;

describe("heatMudAttack", () => {
	let mutant: TestFighter;
	let player: TestFighter;

	function use(func: FightActionFunc, secondaryEffectRoll: number): FightActionResult {
		vi.restoreAllMocks();
		fixFightRandomness({ secondaryEffectRoll });
		return func(mutant, player, HEAT_MUD, 1, {} as never);
	}

	beforeEach(() => {
		mutant = new TestFighter();
		player = new TestFighter();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("hits an opponent dirtied by a mud shot, and misses a clean one", () => {
		const onClean = use(heatMudAttack, ORDINARY_ROLL);
		expect(onClean.attackStatus).toBe(FightActionStatus.MISSED);

		use(mudShotAttack, ORDINARY_ROLL);
		expect(player.alteration?.id).toBe(FightAlterations.DIRTY);

		const onDirty = use(heatMudAttack, ORDINARY_ROLL);
		expect(onDirty.attackStatus).toBe(FightActionStatus.NORMAL);
		expect(onDirty.damages).toBeGreaterThan(onClean.damages as number);
	});

	it("misses an opponent suffering from another alteration", () => {
		player.alteration = fightAlterationById(FightAlterations.POISONED);
		expect(use(heatMudAttack, ORDINARY_ROLL).attackStatus).toBe(FightActionStatus.MISSED);
	});

	it.each([
		[14, FightActionStatus.MISSED],
		[15, FightActionStatus.NORMAL]
	])("keeps a small failure rate against a dirty opponent (roll %i)", (roll, status) => {
		player.alteration = fightAlterationById(FightAlterations.DIRTY);
		expect(use(heatMudAttack, roll).attackStatus).toBe(status);
	});
});
