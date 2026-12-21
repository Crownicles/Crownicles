import {
	afterEach, describe, expect, it, vi
} from "vitest";
import {
	FightAction, FightActionDataController
} from "../../../src/data/FightAction";
import {
	FightAlteration, FightAlterationDataController
} from "../../../src/data/FightAlteration";
import type { Fighter } from "../../../src/core/fights/fighter/Fighter";
import type { FightController } from "../../../src/core/fights/FightController";
import type { FightActionResult } from "../../../../Lib/src/types/FightActionResult";
import type { FightAlterationResult } from "../../../../Lib/src/types/FightAlterationResult";
import {
	PetAssistance, PetAssistanceDataController
} from "../../../src/data/PetAssistance";
import type { PlayerBaseFighter } from "../../../src/core/fights/fighter/PlayerBaseFighter";
import { PetAssistanceState } from "../../../../Lib/src/types/PetAssistanceResult";
import { FIGHT_BACKGROUND_EFFECTS } from "../../../../Lib/src/types/FightAffection";

const RAW_DAMAGE = 100;
const NO_FIGHT = null as unknown as FightController;

/**
 * These tests verify that the enchantment damage multipliers are actually applied to the damage flowing through
 * FightAction.use and FightAlteration.happen, not just computed. The alteration/action functions are stubbed so the
 * only thing under test is the multiplier application performed by the two entry points.
 */
describe("Enchantment damage multiplier application", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("FightAction.use", () => {
		it("scales the dealt damage by the sender's outgoing and the receiver's incoming multipliers", () => {
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightActionResult
			);

			const action = new FightAction();
			action.id = "testAttack";

			const receivedDamage: number[] = [];
			const sender = {
				getEnchantmentDamageDealtMultiplier: () => 1.5,
				getActionTypeDamageMultiplier: () => 1,
				damage: (): number => 0
			} as unknown as Fighter;
			const receiver = {
				getEnchantmentDamageTakenMultiplier: () => 0.8,
				getAffectionMultiplier: () => 1,
				getResistanceMultiplier: () => 1,
				getReflectedDamage: () => 0,
				damage: (value: number): number => {
					receivedDamage.push(value);
					return 0;
				}
			} as unknown as Fighter;

			const result = action.use(sender, receiver, 1, NO_FIGHT);

			// round(100 * 1.5 * 0.8) = 120
			expect(result.damages).toBe(120);
			expect(receivedDamage[0]).toBe(120);
		});

		it("leaves the damage unchanged when neither fighter has an enchantment", () => {
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightActionResult
			);

			const action = new FightAction();
			action.id = "testAttack";

			const sender = {
				getEnchantmentDamageDealtMultiplier: () => 1,
				getActionTypeDamageMultiplier: () => 1,
				damage: (): number => 0
			} as unknown as Fighter;
			const receiver = {
				getEnchantmentDamageTakenMultiplier: () => 1,
				getAffectionMultiplier: () => 1,
				getResistanceMultiplier: () => 1,
				getReflectedDamage: () => 0,
				damage: (): number => 0
			} as unknown as Fighter;

			const result = action.use(sender, receiver, 1, NO_FIGHT);

			expect(result.damages).toBe(RAW_DAMAGE);
		});
	});

	describe("FightAlteration.happen", () => {
		function buildAffected(takenMultiplier: number, resistanceMultiplier: number, fragileMultiplier = 1): { fighter: Fighter; receivedDamage: number[] } {
			const receivedDamage: number[] = [];
			const fighter = {
				alterationTurn: 0,
				damage: (value: number): number => {
					receivedDamage.push(value);
					return 0;
				},
				getEnchantmentDamageTakenMultiplier: () => takenMultiplier,
				getAffectionMultiplier: (effect: string) => (effect === FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN ? fragileMultiplier : 1),
				getAlterationResistanceMultiplier: () => resistanceMultiplier
			} as unknown as Fighter;
			return {
				fighter, receivedDamage
			};
		}

		it("reduces the damage-over-time by the alteration resistance multiplier (opposite-element protection)", () => {
			vi.spyOn(FightAlterationDataController, "getFightAlterationFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightAlterationResult
			);

			const alteration = new FightAlteration();
			alteration.id = "frozen";
			const {
				fighter, receivedDamage
			} = buildAffected(1, 0.75);

			const result = alteration.happen(fighter, {} as unknown as Fighter, 1, NO_FIGHT);

			// round(100 * 1 * 0.75) = 75
			expect(result.damages).toBe(75);
			expect(receivedDamage[0]).toBe(75);
		});

		it("stacks the defense (damage taken) multiplier with the alteration resistance multiplier", () => {
			vi.spyOn(FightAlterationDataController, "getFightAlterationFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightAlterationResult
			);

			const alteration = new FightAlteration();
			alteration.id = "frozen";
			const {
				fighter, receivedDamage
			} = buildAffected(0.9, 0.75);

			const result = alteration.happen(fighter, {} as unknown as Fighter, 1, NO_FIGHT);

			// round(100 * 0.9 * 0.75) = 68 (67.5 rounded)
			expect(result.damages).toBe(68);
			expect(receivedDamage[0]).toBe(68);
		});

		it("raises the damage-over-time a fragile fighter suffers", () => {
			vi.spyOn(FightAlterationDataController, "getFightAlterationFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightAlterationResult
			);

			const alteration = new FightAlteration();
			alteration.id = "burned";
			const {
				fighter, receivedDamage
			} = buildAffected(0.8, 1, 1.25);

			const result = alteration.happen(fighter, {} as unknown as Fighter, 1, NO_FIGHT);

			// round(100 * 0.8 * 1.25) = 100
			expect(result.damages).toBe(100);
			expect(receivedDamage[0]).toBe(100);
		});
	});

	describe("fragile receiver", () => {
		it("raises the damage of an action received by a fragile fighter", () => {
			vi.spyOn(FightActionDataController, "getFightActionFunction").mockReturnValue(
				() => ({ damages: RAW_DAMAGE }) as FightActionResult
			);
			const action = new FightAction();
			action.id = "testAttack";
			const receivedDamage: number[] = [];
			const sender = {
				getEnchantmentDamageDealtMultiplier: () => 1,
				getActionTypeDamageMultiplier: () => 1,
				damage: (): number => 0
			} as unknown as Fighter;
			const receiver = {
				getEnchantmentDamageTakenMultiplier: () => 0.8,
				getAffectionMultiplier: (effect: string) => (effect === FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN ? 1.25 : 1),
				getResistanceMultiplier: () => 1,
				getReflectedDamage: () => 0,
				damage: (value: number): number => {
					receivedDamage.push(value);
					return 0;
				}
			} as unknown as Fighter;

			const result = action.use(sender, receiver, 1, NO_FIGHT);

			// round(100 * 0.8 * 1.25) = 100
			expect(result.damages).toBe(100);
			expect(receivedDamage[0]).toBe(100);
		});

		it("raises the damage of a pet received by a fragile fighter", async () => {
			vi.spyOn(PetAssistanceDataController, "getPetAssistanceFunction").mockReturnValue(
				() => Promise.resolve({
					assistanceStatus: PetAssistanceState.SUCCESS, damages: 40
				})
			);
			const assistance = new PetAssistance();
			assistance.id = "testBite";
			const receivedDamage: number[] = [];
			const opponent = {
				getAffectionMultiplier: (effect: string) => (effect === FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN ? 1.25 : 1),
				damage: (value: number): number => {
					receivedDamage.push(value);
					return 0;
				}
			} as unknown as Fighter;

			const result = await assistance.execute({} as PlayerBaseFighter, opponent, 1, NO_FIGHT);

			expect(result?.damages).toBe(50);
			expect(receivedDamage).toEqual([50]);
		});
	});
});
