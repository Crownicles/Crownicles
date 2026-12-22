import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import lowBlow from "../../../../../src/core/fights/actions/interfaces/monsters/lowBlow";
import rivalSlash from "../../../../../src/core/fights/actions/interfaces/monsters/rivalSlash";
import woundStrike from "../../../../../src/core/fights/actions/interfaces/monsters/woundStrike";
import counterAttack from "../../../../../src/core/fights/actions/interfaces/players/counterAttack";
import veilAwakening from "../../../../../src/core/fights/actions/interfaces/players/veilAwakening";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import { FightController } from "../../../../../src/core/fights/FightController";
import { FightOvertimeBehavior } from "../../../../../src/core/fights/FightOvertimeBehavior";
import { MonsterFighter } from "../../../../../src/core/fights/fighter/MonsterFighter";
import { PlayerFighter } from "../../../../../src/core/fights/fighter/PlayerFighter";
import {
	FightAction, FightActionDataController, FightActionFunc
} from "../../../../../src/data/FightAction";
import { MonsterDataController } from "../../../../../src/data/Monster";
import {
	FightActionResult, FightStatBuffed
} from "../../../../../../Lib/src/types/FightActionResult";
import { FightActionStatus } from "../../../../../../Lib/src/types/FightActionStatus";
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

const VEIL = action(VeilTalismanConstants.AWAKENING_ACTION_ID);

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

		it("alters neither a missed nor a veiled player", () => {
			const missed = use(blow, {
				secondaryEffectRoll: 5, bool: true
			});
			expect([missed.attackStatus, player.alteration]).toEqual([FightActionStatus.MISSED, null]);
			player.fightActionsHistory = [VEIL, action(PLAYER.SIMPLE_ATTACK)];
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

		it("takes no advantage of a player who concentrates, protects itself or wears the veil", () => {
			const healthy = use(woundStrike).damages;
			for (const alteration of [FightAlterations.CONCENTRATED, FightAlterations.PROTECTED]) {
				player.alteration = fightAlterationById(alteration);
				expect(use(woundStrike).damages).toBe(healthy);
			}
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			player.fightActionsHistory = [VEIL];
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

	describe("veil", () => {
		it("clears the alteration, gives some energy back and throws the opponent off for the rest of the fight", () => {
			fixFightRandomness();
			player = new TestFighter({ energy: 300 });
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			const damagesBefore = use(woundStrike).damages!;
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);

			const result = veilAwakening(player, sorren, VEIL, 9, {} as never);

			expect(result.customMessage).toBe(true);
			expect([player.alteration, player.getEnergy(), sorren.getDefense()]).toEqual([null, 350, 60]);
			for (let turn = 0; turn < 30; turn++) {
				sorren.reduceCounters();
			}
			expect(use(woundStrike).damages! / damagesBefore).toBeCloseTo(0.6 / 1.3, 1);
		});

		/**
		 * Player of the duel, with only what the veil depends on
		 */
		function veilOf(options: { receivesVeil: boolean; energy: number; history?: FightAction[] }): string | undefined {
			const fighter = Object.assign(Object.create(PlayerFighter.prototype) as PlayerFighter, {
				receivesVeil: options.receivesVeil,
				fightActionsHistory: options.history ?? [],
				stats: {
					energy: options.energy, maxEnergy: 1000
				}
			});
			return fighter.getOpeningAction()?.id;
		}

		it("is thrown once, to a player low on energy, in the duel only", () => {
			const threshold = 1000 * VeilTalismanConstants.AWAKENING_ENERGY_RATIO;
			expect(veilOf({ receivesVeil: true, energy: threshold - 1 })).toBe(VeilTalismanConstants.AWAKENING_ACTION_ID);
			expect(veilOf({ receivesVeil: true, energy: threshold })).toBeUndefined();
			expect(veilOf({ receivesVeil: false, energy: 1 })).toBeUndefined();
			expect(veilOf({ receivesVeil: true, energy: 1, history: [VEIL] })).toBeUndefined();
		});

		it("comes before the bleeding of the player, who still chooses an action", async () => {
			fixFightRandomness();
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockImplementation(id => id === VEIL.id
				? veilAwakening
				: () => ({
					attackStatus: FightActionStatus.NORMAL, damages: 1
				}));
			const rival = new MonsterFighter(50, MonsterDataController.instance.getById(VeilTalismanConstants.RIVAL_MONSTER_ID)!);
			player = Object.assign(new TestFighter({
				speed: 100_000, energy: 300
			}), { player: { rage: 0 } });
			player.alteration = fightAlterationById(FightAlterations.BLEEDING);
			vi.spyOn(player, "getOpeningAction").mockReturnValueOnce(VEIL).mockReturnValue(null);
			const chooseAction = vi.spyOn(player, "chooseAction");

			await new FightController({
				fighter1: player as never, fighter2: rival
			}, {
				overtimeBehavior: FightOvertimeBehavior.INCREASE_DAMAGE_PVE, context: {} as never, silentMode: true
			}).startFight([]);

			expect([player.alteration, player.getEnergy()]).toEqual([null, 350]);
			expect(player.fightActionsHistory.map(({ id }) => id)).toEqual([VEIL.id]);
			expect(chooseAction).toHaveBeenCalledOnce();
			expect(rival.fightActionsHistory).toEqual([]);
		});
	});
});
