import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import franticStudy from "../../../../../src/core/fights/actions/interfaces/monsters/franticStudy";
import rivalSlash from "../../../../../src/core/fights/actions/interfaces/monsters/rivalSlash";
import studyOpponent from "../../../../../src/core/fights/actions/interfaces/monsters/studyOpponent";
import woundStrike from "../../../../../src/core/fights/actions/interfaces/monsters/woundStrike";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import {
	FightAction, FightActionDataController, FightActionFunc
} from "../../../../../src/data/FightAction";
import { ClassDataController } from "../../../../../src/data/Class";
import { MonsterDataController } from "../../../../../src/data/Monster";
import counterAttack from "../../../../../src/core/fights/actions/interfaces/players/counterAttack";
import { FightController } from "../../../../../src/core/fights/FightController";
import { FightOvertimeBehavior } from "../../../../../src/core/fights/FightOvertimeBehavior";
import type { Fighter } from "../../../../../src/core/fights/fighter/Fighter";
import { MonsterFighter } from "../../../../../src/core/fights/fighter/MonsterFighter";
import {
	FightActionResult, FightStatBuffed
} from "../../../../../../Lib/src/types/FightActionResult";
import { FightActionStatus } from "../../../../../../Lib/src/types/FightActionStatus";
import { FightConstants } from "../../../../../../Lib/src/constants/FightConstants";
import { fightAlterationById } from "../../FightTestData";
import {
	fixFightRandomness, FightRolls
} from "../FightRandomness";
import { TestFighter } from "../players/TestFighter";

const {
	PLAYER, MONSTER, ALTERATION
} = FightConstants.FIGHT_ACTIONS;

function action(id: string): FightAction {
	return FightActionDataController.instance.getById(id)!;
}

describe("moves of Sorren", () => {
	let sorren: TestFighter;
	let player: TestFighter;

	function use(func: FightActionFunc, rolls: FightRolls = {}): FightActionResult {
		vi.restoreAllMocks();
		fixFightRandomness(rolls);
		return func(sorren, player, action(MONSTER.WOUND_STRIKE), 1, {} as never);
	}

	/**
	 * Wound strike once the player answered the study of an action
	 */
	function strikeAfter(studied: string, answer: string, rolls: FightRolls = {}): FightActionResult {
		player.fightActionsHistory = [action(studied), answer === ALTERATION.OUT_OF_BREATH ? fightAlterationById(answer) as never : action(answer)];
		return use(woundStrike, rolls);
	}

	beforeEach(() => {
		sorren = new TestFighter();
		player = new TestFighter();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("study", () => {
		it("spends the turn preparing the wound strike, and says so", () => {
			player.fightActionsHistory = [action(PLAYER.QUICK_ATTACK)];
			const result = use(studyOpponent);
			expect(result.customMessage).toBe(true);
			expect(result.damages ?? 0).toBe(0);
			expect(sorren.nextFightAction?.id).toBe(MONSTER.WOUND_STRIKE);
		});

		it("prepares nothing against a player who has not acted yet", () => {
			expect(use(studyOpponent)).toMatchObject({ customMessageFail: true });
			expect(sorren.nextFightAction).toBeNull();
		});

		it("prepares the wound strike as well when he lost his calm", () => {
			expect(use(franticStudy).customMessage).toBe(true);
			expect(sorren.nextFightAction?.id).toBe(MONSTER.WOUND_STRIKE);
		});
	});

	describe("wound strike", () => {
		it("punishes a repeated action, and only grazes a player who changes", () => {
			const repeated = strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.QUICK_ATTACK);
			const defense = sorren.getDefense();
			expect(repeated.customMessage).toBe(true);
			expect(defense).toBe(100);

			const surprised = strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.SIMPLE_ATTACK);
			expect(surprised.customMessageFail).toBe(true);
			expect(surprised.damages! / repeated.damages!).toBeCloseTo(0.2, 1);
			expect(sorren.getDefense()).toBe(85);
		});

		it("does not take a player who could not act for a surprising one", () => {
			for (const helpless of [PLAYER.NONE, ALTERATION.OUT_OF_BREATH]) {
				expect(strikeAfter(PLAYER.QUICK_ATTACK, helpless).customMessage).toBe(true);
			}
		});

		it("hurts a bleeding player more, but no other alteration changes it", () => {
			const healthy = strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.QUICK_ATTACK).damages!;
			player.alteration = fightAlterationById(FightAlterations.STUNNED);
			expect(strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.QUICK_ATTACK).damages).toBe(healthy);
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			expect(strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.QUICK_ATTACK).damages! / healthy).toBeCloseTo(1.25, 1);
		});

		it("may be followed by a frantic study under half of his energy, and lowers his guard further when surprised", () => {
			sorren = new TestFighter({ energy: 500 });
			strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.SIMPLE_ATTACK, { bool: true });
			expect([sorren.nextFightAction, sorren.getDefense()]).toEqual([null, 85]);

			sorren = new TestFighter({ energy: 499 });
			strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.SIMPLE_ATTACK, { bool: true });
			expect([sorren.nextFightAction?.id, sorren.getDefense()]).toEqual([MONSTER.FRANTIC_STUDY, 75]);

			sorren = new TestFighter({ energy: 499 });
			strikeAfter(PLAYER.QUICK_ATTACK, PLAYER.SIMPLE_ATTACK, { bool: false });
			expect(sorren.nextFightAction).toBeNull();
		});

		it("leaves every class with an answer: another action than the one studied", () => {
			for (const playerClass of ClassDataController.instance.getValuesArray()) {
				expect(new Set(playerClass.fightActionsIds).size, String(playerClass.id)).toBeGreaterThanOrEqual(3);
			}
		});
	});

	describe("in a fight", () => {
		const MOVES: Record<string, FightActionFunc> = {
			[MONSTER.STUDY_OPPONENT]: studyOpponent,
			[MONSTER.FRANTIC_STUDY]: franticStudy,
			[MONSTER.WOUND_STRIKE]: woundStrike,
			[PLAYER.COUNTER_ATTACK]: counterAttack
		};
		const HIT: FightActionFunc = () => ({
			attackStatus: FightActionStatus.NORMAL, damages: 1
		});

		/**
		 * Fight started by the player, against Sorren who studies as soon as he can choose
		 */
		async function startDuel(): Promise<{ fight: FightController; rival: MonsterFighter }> {
			fixFightRandomness();
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockImplementation(id => MOVES[id] ?? HIT);
			const rival = new MonsterFighter(50, MonsterDataController.instance.getById("sorren")!);
			vi.spyOn(rival, "getRandomAvailableFightAction").mockReturnValue(action(MONSTER.STUDY_OPPONENT));
			player = Object.assign(new TestFighter({ speed: 100_000 }), { player: { rage: 0 } });
			const fight = new FightController({
				fighter1: player as never, fighter2: rival
			}, {
				overtimeBehavior: FightOvertimeBehavior.INCREASE_DAMAGE_PVE, context: {} as never, silentMode: true
			});
			await fight.startFight([]);
			return {
				fight, rival
			};
		}

		function moves(fighter: Fighter): string[] {
			return fighter.fightActionsHistory.map(({ id }) => id);
		}

		it("follows each study with the strike, judging the answer to that study", async () => {
			const {
				fight, rival
			} = await startDuel();
			await fight.executeFightAction(action(PLAYER.QUICK_ATTACK), true, []);
			expect(moves(rival)).toEqual([MONSTER.STUDY_OPPONENT]);

			const energy = player.getEnergy();
			await fight.executeFightAction(action(PLAYER.QUICK_ATTACK), true, []);
			const punished = energy - player.getEnergy();
			expect(moves(rival)).toEqual([MONSTER.STUDY_OPPONENT, MONSTER.WOUND_STRIKE]);

			await fight.executeFightAction(action(PLAYER.QUICK_ATTACK), true, []);
			const energyBeforeGraze = player.getEnergy();
			await fight.executeFightAction(action(PLAYER.SIMPLE_ATTACK), true, []);
			expect(moves(rival).slice(2)).toEqual([MONSTER.STUDY_OPPONENT, MONSTER.WOUND_STRIKE]);
			expect(energyBeforeGraze - player.getEnergy()).toBeLessThan(punished / 3);
		});

		it.each([MONSTER.STUDY_OPPONENT, MONSTER.FRANTIC_STUDY, MONSTER.WOUND_STRIKE])("cannot be turned against him by a counter attack: %s", id => {
			sorren.fightActionsHistory = [action(id)];
			const result = counterAttack(player, sorren, action(PLAYER.COUNTER_ATTACK), 3, {} as never);
			expect(result.usedAction).toBeUndefined();
			expect(player.nextFightAction).toBeNull();
			expect(player.getDefense()).toBe(100);
		});

		it("never tells of allies he does not have", () => {
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			for (const answer of [PLAYER.QUICK_ATTACK, PLAYER.SIMPLE_ATTACK]) {
				const stats = (strikeAfter(PLAYER.QUICK_ATTACK, answer).buffs ?? []).map(({ stat }) => stat);
				expect(stats).not.toContain(FightStatBuffed.SUMMON);
			}
		});
	});

	describe("gash", () => {
		it("hurts and often makes the player bleed", () => {
			expect(use(rivalSlash).damages).toBeGreaterThan(0);
			expect(player.alteration).toBeNull();
			use(rivalSlash, { bool: probability => probability === 0.5 });
			expect(player.alteration?.id).toBe(FightAlterations.BLEEDING);
		});

		it("does not wound when it misses", () => {
			const result = use(rivalSlash, {
				secondaryEffectRoll: 5, bool: true
			});
			expect(result.attackStatus).toBe(FightActionStatus.MISSED);
			expect(player.alteration).toBeNull();
		});
	});
});
