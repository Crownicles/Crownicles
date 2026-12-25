import {
	describe, expect, it
} from "vitest";
import { TestFighter } from "../actions/players/TestFighter";
import { FightActionController } from "../../../../src/core/fights/actions/FightActionController";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../../../../Lib/src/types/FightAffection";
import {
	FightActionResult, FightStatBuffed
} from "../../../../../Lib/src/types/FightActionResult";
import { FightStatModifierOperation } from "../../../../../Lib/src/types/FightStatModifierOperation";
import { FightAlterations } from "../../../../src/core/fights/actions/FightAlterations";
import { fightAlterationById } from "../FightTestData";
import { FightActionStatus } from "../../../../../Lib/src/types/FightActionStatus";

const STUNNED_START: FighterAffectionEffects = {
	affectionId: "confounded",
	startingState: {
		alterationId: FightAlterations.STUNNED, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
	},
	backgroundEffects: []
};

function startedWith(affection: FighterAffectionEffects): TestFighter {
	const fighter = new TestFighter();
	fighter.setAffection(affection);
	fighter.applyAffectionStartingState();
	return fighter;
}

function newResult(): FightActionResult {
	return {
		attackStatus: FightActionStatus.NORMAL, damages: 0
	};
}

describe("Fighter affection", () => {
	describe("background effects", () => {
		it("changes the attack and the defense of a drunk fighter for the whole fight", () => {
			const fighter = new TestFighter();

			fighter.setAffection({
				affectionId: "drunk",
				backgroundEffects: [
					{
						effect: FIGHT_BACKGROUND_EFFECTS.ATTACK, multiplier: 1.05
					},
					{
						effect: FIGHT_BACKGROUND_EFFECTS.DEFENSE, multiplier: 0.7
					}
				]
			});

			expect([fighter.getAttack(), fighter.getDefense(), fighter.getSpeed()]).toEqual([105, 70, 100]);
			expect(fighter.getAffection()?.affectionId).toBe("drunk");
		});

		it("halves the speed of a famished fighter, and tells the damages taken by a fragile one", () => {
			const fighter = new TestFighter();

			fighter.setAffection({
				affectionId: "famished",
				backgroundEffects: [
					{
						effect: FIGHT_BACKGROUND_EFFECTS.SPEED, multiplier: 0.5
					},
					{
						effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
					}
				]
			});

			expect([fighter.getAttack(), fighter.getDefense(), fighter.getSpeed()]).toEqual([100, 100, 50]);
			expect(fighter.getAffectionMultiplier(FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN)).toBe(1.25);
			expect(fighter.getAffectionMultiplier(FIGHT_BACKGROUND_EFFECTS.HEALING)).toBe(1);
		});

		it("has no affection and no multiplier until it is given one", () => {
			const fighter = new TestFighter();

			expect(fighter.getAffection()).toBeNull();
			expect(fighter.getAffectionMultiplier(FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN)).toBe(1);
		});

		it("receives only a share of its heals when its affection reduces them, cursed or not", () => {
			const sick: FighterAffectionEffects = {
				affectionId: "sick",
				backgroundEffects: [{
					effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
				}]
			};
			const fighter = new TestFighter({ energy: 500 });
			fighter.setAffection(sick);
			const cursed = new TestFighter({ energy: 500 });
			cursed.setAffection(sick);
			cursed.newAlteration(fightAlterationById(FightAlterations.CURSED));
			const result = newResult();
			const heal = {
				selfTarget: true, stat: FightStatBuffed.ENERGY, operator: FightStatModifierOperation.ADDITION, value: 40
			};

			FightActionController.applyBuff(result, heal, fighter, null);
			FightActionController.applyBuff(result, heal, cursed, null);

			expect([fighter.getEnergy(), cursed.getEnergy()]).toEqual([520, 514]);
			expect(result.buffs?.map(buff => buff.value)).toEqual([20, 14]);
		});

		it("does not reduce the energy a sick fighter loses", () => {
			const fighter = new TestFighter({ energy: 500 });
			fighter.setAffection({
				affectionId: "sick",
				backgroundEffects: [{
					effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
				}]
			});

			FightActionController.applyBuff(newResult(), {
				selfTarget: true, stat: FightStatBuffed.ENERGY, operator: FightStatModifierOperation.ADDITION, value: -40
			}, fighter, null);

			expect(fighter.getEnergy()).toBe(460);
		});
	});

	describe("starting state", () => {
		it("starts the fight with the starting state of its affection", () => {
			const fighter = new TestFighter();
			fighter.setAffection(STUNNED_START);

			expect(fighter.applyAffectionStartingState()).toBe(true);
			expect(fighter.alteration?.id).toBe(FightAlterations.STUNNED);
			expect(fighter.alterationTurn).toBe(0);
		});

		it("does not start with a starting state avoided by its weapon, nor without affection", () => {
			const protectedFighter = new TestFighter();
			protectedFighter.setAffection({
				affectionId: "burning",
				startingState: {
					alterationId: FightAlterations.BURNED, outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED, enchantmentId: "frozenDamage1"
				},
				backgroundEffects: []
			});
			const healthy = new TestFighter();

			expect([protectedFighter.applyAffectionStartingState(), healthy.applyAffectionStartingState()]).toEqual([false, false]);
			expect([protectedFighter.alteration, healthy.alteration]).toEqual([null, null]);
		});

		it("lets an alteration inflicted by the opponent replace the starting state", () => {
			const fighter = startedWith(STUNNED_START);
			const result = newResult();

			FightActionController.applyAlteration(result, {
				selfTarget: false, alteration: FightAlterations.PARALYZED
			}, fighter);

			expect(fighter.alteration?.id).toBe(FightAlterations.PARALYZED);
			expect(result.alterations).toEqual([{
				selfTarget: false, alteration: FightAlterations.PARALYZED
			}]);
		});

		it("makes an alteration the fighter gives itself fail during the starting state, as during any alteration", () => {
			const fighter = startedWith(STUNNED_START);
			const result = newResult();

			FightActionController.applyAlteration(result, {
				selfTarget: true, alteration: FightAlterations.CONCENTRATED
			}, fighter);

			expect(fighter.alteration?.id).toBe(FightAlterations.STUNNED);
			expect(result.alterations).toBeUndefined();
		});

		it("keeps the starting state when an alteration comes from elsewhere than the opponent", () => {
			const fighter = startedWith(STUNNED_START);

			fighter.newAlteration(fightAlterationById(FightAlterations.PROTECTED));

			expect(fighter.alteration?.id).toBe(FightAlterations.STUNNED);
		});

		it("keeps the alteration of the opponent once it replaced the starting state", () => {
			const fighter = startedWith(STUNNED_START);

			FightActionController.applyAlteration(newResult(), {
				selfTarget: false, alteration: FightAlterations.PARALYZED
			}, fighter);
			FightActionController.applyAlteration(newResult(), {
				selfTarget: false, alteration: FightAlterations.BURNED
			}, fighter);

			expect(fighter.alteration?.id).toBe(FightAlterations.PARALYZED);
		});

		it("no longer lets the opponent replace an alteration once the starting state healed", () => {
			const fighter = startedWith(STUNNED_START);
			fighter.removeAlteration();
			fighter.newAlteration(fightAlterationById(FightAlterations.PROTECTED));

			FightActionController.applyAlteration(newResult(), {
				selfTarget: false, alteration: FightAlterations.BURNED
			}, fighter);

			expect(fighter.alteration?.id).toBe(FightAlterations.PROTECTED);
		});
	});
});
