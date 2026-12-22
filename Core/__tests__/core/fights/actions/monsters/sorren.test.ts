import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import lowBlow from "../../../../../src/core/fights/actions/interfaces/monsters/lowBlow";
import overconfidence from "../../../../../src/core/fights/actions/interfaces/monsters/overconfidence";
import rivalSlash from "../../../../../src/core/fights/actions/interfaces/monsters/rivalSlash";
import woundStrike from "../../../../../src/core/fights/actions/interfaces/monsters/woundStrike";
import counterAttack from "../../../../../src/core/fights/actions/interfaces/players/counterAttack";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import { FightController } from "../../../../../src/core/fights/FightController";
import { FightOvertimeBehavior } from "../../../../../src/core/fights/FightOvertimeBehavior";
import { MonsterFighter } from "../../../../../src/core/fights/fighter/MonsterFighter";
import { RivalFighter } from "../../../../../src/core/fights/fighter/RivalFighter";
import {
	FightAction, FightActionDataController, FightActionFunc
} from "../../../../../src/data/FightAction";
import { MonsterDataController } from "../../../../../src/data/Monster";
import {
	FightActionResult, FightStatBuffed
} from "../../../../../../Lib/src/types/FightActionResult";
import { FightActionStatus } from "../../../../../../Lib/src/types/FightActionStatus";
import { FightStatModifierOperation } from "../../../../../../Lib/src/types/FightStatModifierOperation";
import { FightConstants } from "../../../../../../Lib/src/constants/FightConstants";
import { VeilTalismanConstants } from "../../../../../../Lib/src/constants/VeilTalismanConstants";
import { fightAlterationById } from "../../FightTestData";
import {
	fixFightRandomness, FightRolls
} from "../FightRandomness";
import { TestFighter } from "../players/TestFighter";

const {
	PLAYER, MONSTER
} = FightConstants.FIGHT_ACTIONS;

function action(id: string): FightAction {
	return FightActionDataController.instance.getById(id)!;
}

const OVERCONFIDENCE = action(VeilTalismanConstants.OVERCONFIDENCE_ACTION_ID);

describe("duel against Sorren", () => {
	let sorren: TestFighter;
	let player: TestFighter;

	function use(func: FightActionFunc, rolls: FightRolls = {}): FightActionResult {
		vi.restoreAllMocks();
		fixFightRandomness(rolls);
		return func(sorren, player, action(MONSTER.WOUND_STRIKE), 1, {} as never);
	}

	beforeEach(() => {
		sorren = new TestFighter();
		player = new TestFighter();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe.each([
		["gash", rivalSlash, 0.5, FightAlterations.BLEEDING],
		["low blow", lowBlow, 0.35, FightAlterations.STUNNED]
	])("%s", (_name, blow, probability, alteration) => {
		it("hurts, and may alter the player", () => {
			expect(use(blow).damages).toBeGreaterThan(0);
			expect(player.alteration).toBeNull();
			use(blow, { bool: drawn => drawn === probability });
			expect(player.alteration?.id).toBe(alteration);
		});

		it("alters neither a missed player nor any player once overconfident", () => {
			const missed = use(blow, {
				secondaryEffectRoll: 5, bool: true
			});
			expect([missed.attackStatus, player.alteration]).toEqual([FightActionStatus.MISSED, null]);
			sorren.becomeOverconfident();
			expect(use(blow, { bool: true }).damages).toBeGreaterThan(0);
			expect(player.alteration).toBeNull();
		});
	});

	describe("wound strike", () => {
		it("hits a weakened player harder, and tells it", () => {
			const healthy = use(woundStrike);
			expect(healthy.customMessage).toBeFalsy();
			for (const alteration of [FightAlterations.BLEEDING, FightAlterations.STUNNED]) {
				player.alteration = fightAlterationById(alteration);
				const result = use(woundStrike);
				expect(result.damages! / healthy.damages!).toBeCloseTo(1.3, 1);
				expect(result.customMessage).toBe(true);
				expect((result.buffs ?? []).map(({ stat }) => stat)).not.toContain(FightStatBuffed.SUMMON);
			}
		});

		it("takes no advantage of a player who concentrates or protects itself, nor of anyone once overconfident", () => {
			const healthy = use(woundStrike).damages;
			for (const alteration of [FightAlterations.CONCENTRATED, FightAlterations.PROTECTED]) {
				player.alteration = fightAlterationById(alteration);
				expect(use(woundStrike).damages).toBe(healthy);
			}
			sorren.becomeOverconfident();
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			expect(use(woundStrike)).toMatchObject({ damages: healthy });
		});

		it("tells nothing when it misses", () => {
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			const result = use(woundStrike, { secondaryEffectRoll: 5 });
			expect([result.attackStatus, result.customMessage]).toEqual([FightActionStatus.MISSED, undefined]);
		});

		it("can be countered without anything left to the player", () => {
			sorren.fightActionsHistory = [action(MONSTER.WOUND_STRIKE)];
			fixFightRandomness();
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockReturnValue(woundStrike);
			const result = counterAttack(player, sorren, action(PLAYER.COUNTER_ATTACK), 3, {} as never);
			expect(result.usedAction?.result).toMatchObject({ customMessage: false });
			expect([player.nextFightAction, player.getDefense()]).toEqual([null, 100]);
		});
	});

	describe("overconfidence", () => {
		it("weakens the rival for the rest of the fight, and lets the player recover", () => {
			fixFightRandomness();
			player = new TestFighter({ energy: 300 });
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			const damagesBefore = use(woundStrike).damages!;
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);

			const result = overconfidence(sorren, player, OVERCONFIDENCE, 9, {} as never);

			expect(result.customMessage).toBe(true);
			expect(result.buffs?.map(({
				stat, selfTarget
			}) => [stat, selfTarget])).toEqual([
				[FightStatBuffed.DAMAGE_BOOST, true],
				[FightStatBuffed.DEFENSE, true],
				[FightStatBuffed.ENERGY, false]
			]);
			expect([player.alteration, player.getEnergy(), sorren.getDefense()]).toEqual([null, 350, 60]);
			for (let turn = 0; turn < 30; turn++) {
				sorren.reduceCounters();
			}
			expect(use(woundStrike).damages! / damagesBefore).toBeCloseTo(0.6 / 1.3, 1);
		});

		it("keeps what the player gave itself to fight better, and clears the effects of what weakened it", () => {
			for (const alteration of [FightAlterations.CONCENTRATED, FightAlterations.PROTECTED]) {
				player = new TestFighter();
				player.alteration = fightAlterationById(alteration);
				player.recoverFromWeakness();
				expect(player.alteration?.id).toBe(alteration);
			}
			const weak = fightAlterationById(FightAlterations.WEAK);
			player = new TestFighter();
			player.alteration = weak;
			for (const modify of ["applyAttackModifier", "applyDefenseModifier", "applySpeedModifier"] as const) {
				player[modify]({
					origin: weak, operation: FightStatModifierOperation.MULTIPLIER, value: 0.3
				});
			}
			player.recoverFromWeakness();
			expect([player.alteration, player.getAttack(), player.getDefense(), player.getSpeed()]).toEqual([null, 100, 100, 100]);
		});

		describe("in a fight", () => {
			let fight: FightController;
			let rival: MonsterFighter;
			let reactions: number;

			async function startDuel(energy: number, {
				Rival = RivalFighter, alteration = null
			}: { Rival?: typeof MonsterFighter; alteration?: string | null } = {}): Promise<void> {
				fixFightRandomness();
				reactions = 0;
				vi.spyOn(FightActionDataController, "getFightActionFunction").mockImplementation(id => {
					if (id === OVERCONFIDENCE.id) {
						reactions++;
						return overconfidence;
					}
					return () => ({
						attackStatus: FightActionStatus.NORMAL, damages: 10
					});
				});
				rival = new Rival(50, MonsterDataController.instance.getById(VeilTalismanConstants.RIVAL_MONSTER_ID)!);
				vi.spyOn(rival, "getRandomAvailableFightAction").mockReturnValue(action(MONSTER.WOUND_STRIKE));
				player = Object.assign(new TestFighter({
					speed: 100_000, energy
				}), { player: { rage: 0 } });
				player.alteration = alteration ? fightAlterationById(alteration) : null;
				fight = new FightController({
					fighter1: player as never, fighter2: rival
				}, {
					overtimeBehavior: FightOvertimeBehavior.INCREASE_DAMAGE_PVE, context: {} as never, silentMode: true
				});
				await fight.startFight([]);
			}

			async function play(id: string): Promise<void> {
				await fight.executeFightAction(action(id), true, []);
			}

			it("comes once, at the start of the first turn the player is low on energy", async () => {
				const threshold = 1000 * VeilTalismanConstants.OVERCONFIDENCE_ENERGY_RATIO;
				await startDuel(threshold);
				expect(reactions).toBe(0);
				await play(PLAYER.SIMPLE_ATTACK);
				expect([reactions, player.getEnergy()]).toEqual([1, threshold - 10 + 50]);
				for (let turn = 0; turn < 8; turn++) {
					await play(PLAYER.SIMPLE_ATTACK);
				}
				expect([reactions, rival.isOverconfident()]).toEqual([1, true]);
			});

			it("comes before the bleeding of the player hurts", async () => {
				await startDuel(300, { alteration: FightAlterations.BLEEDING });
				expect([reactions, player.alteration, player.getEnergy()]).toEqual([1, null, 350]);
			});

			it("is a trait of the rival of Brann only", async () => {
				await startDuel(100, { Rival: MonsterFighter });
				await play(PLAYER.SIMPLE_ATTACK);
				expect(reactions).toBe(0);
			});

			it("neither takes the turn of the player nor breaks a chain of two of its actions", async () => {
				await startDuel(1000 * VeilTalismanConstants.OVERCONFIDENCE_ENERGY_RATIO);
				await play(PLAYER.RESTING);
				expect(reactions).toBe(1);
				expect(player.getLastFightActionUsed()?.id).toBe(PLAYER.RESTING);
				expect(fight.getPlayingFighter()).toBe(player);
				expect(rival.fightActionsHistory).toHaveLength(1);
			});
		});
	});
});
