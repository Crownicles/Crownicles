import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import {
	ALTERATION_SLOTS, AlterationConstants
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES
} from "../../../../Lib/src/types/FightAffection";
import {
	getEventFightFleeingAffection,
	getFightAffection,
	getFightAffectionWarning,
	getFighterAffection,
	rebuildFighterAffection,
	resolveFighterAffection
} from "../../../src/core/alterations/AffectionFight";
import { EnchantmentUtils } from "../../../src/core/utils/EnchantmentUtils";
import { FightAlterationDataController } from "../../../src/data/FightAlteration";
import {
	buildPlayer, PlayerValues
} from "../database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 11, 12, 12);
const HOUR_MS = 60 * 60 * 1000;
const { ATTACKER, DEFENDER } = FightConstants.FIGHT_ROLES;

function withAffection(effect: Effect, endOffset: number, lastsUntilTrigger = false): PlayerValues {
	return {
		affectionId: effect.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: lastsUntilTrigger
	};
}

describe("getFightAffection", () => {
	it("counts the affection in attack and in defense during its normal duration", () => {
		const player = buildPlayer(withAffection(Effect.HURT, HOUR_MS));

		expect(getFightAffection(player, ATTACKER, new Date(NOW))).toBe(Effect.HURT);
		expect(getFightAffection(player, DEFENDER, new Date(NOW))).toBe(Effect.HURT);
	});

	it("counts the affection waiting for its trigger in attack only: an absent defender is not weakened for days", () => {
		const player = buildPlayer(withAffection(Effect.HURT, -HOUR_MS, true));

		expect(getFightAffection(player, ATTACKER, new Date(NOW))).toBe(Effect.HURT);
		expect(getFightAffection(player, DEFENDER, new Date(NOW))).toBeNull();
	});

	it("counts no affection once it is over, nor for a player without affection", () => {
		expect(getFightAffection(buildPlayer(withAffection(Effect.HURT, -HOUR_MS)), ATTACKER, new Date(NOW))).toBeNull();
		expect(getFightAffection(buildPlayer(), ATTACKER, new Date(NOW))).toBeNull();
	});
});

describe("resolveFighterAffection", () => {
	it("starts the fight with the starting alteration of the affection", () => {
		expect(resolveFighterAffection(Effect.STARVING, null)).toEqual({
			affectionId: Effect.STARVING.id,
			startingState: {
				alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.WEAK, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
			},
			backgroundEffects: []
		});
	});

	it.each([
		[Effect.BURNING, ItemEnchantment.FROZEN_DAMAGE_1],
		[Effect.FREEZING, ItemEnchantment.BURNED_DAMAGE_1]
	])("protects from the starting state of %s with the weapon enchantment of the opposite element", (affection, enchantment) => {
		expect(resolveFighterAffection(affection, enchantment.id).startingState).toEqual({
			alterationId: affection.effects.fight?.startingAlteration,
			outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED,
			enchantmentId: enchantment.id
		});
	});

	it("does not protect with an enchantment of the same element or of no element", () => {
		expect(resolveFighterAffection(Effect.BURNING, ItemEnchantment.BURNED_DAMAGE_1.id).startingState?.outcome).toBe(FIGHT_STARTING_STATE_OUTCOMES.SET);
		expect(resolveFighterAffection(Effect.FREEZING, ItemEnchantment.PVP_ATTACK_1.id).startingState?.outcome).toBe(FIGHT_STARTING_STATE_OUTCOMES.SET);
	});

	it("does not protect an affection that lost the protection, even with the enchantment of the opposite element", () => {
		expect(resolveFighterAffection(Effect.HYPOTHERMIA, ItemEnchantment.BURNED_DAMAGE_1.id).startingState?.outcome).toBe(FIGHT_STARTING_STATE_OUTCOMES.SET);
	});

	it("gives the background effects without starting state to a fragile or drunk fighter", () => {
		expect(resolveFighterAffection(Effect.HURT, null)).toEqual({
			affectionId: Effect.HURT.id,
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
			}]
		});
		expect(resolveFighterAffection(Effect.INFECTED_WOUND, null)?.backgroundEffects).toContainEqual(expect.objectContaining({ effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN }));
	});

	it("starts an injured fighter bleeding, without making them take more damage", () => {
		const injured = resolveFighterAffection(Effect.INJURED, null);

		expect(injured).toMatchObject({ startingState: { alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.BLEEDING } });
		expect(injured?.backgroundEffects ?? []).not.toContainEqual(expect.objectContaining({ effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN }));
	});

	it("lets a frost weapon bring the fever down in the fights: the heals are less reduced, the delirium stays", () => {
		const frost = ItemEnchantment.FROZEN_DAMAGE_1.id;

		expect(resolveFighterAffection(Effect.FEVERISH, frost)).toEqual({
			affectionId: Effect.FEVERISH.id,
			startingState: {
				alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.CONFUSED, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
			},
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER
			}],
			softenedBy: frost
		});
		expect(resolveFighterAffection(Effect.FEVERISH, ItemEnchantment.BURNED_DAMAGE_1.id)).toMatchObject({
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: AlterationConstants.SICK_HEALING_MULTIPLIER
			}]
		});
		expect(resolveFighterAffection(Effect.FEVERISH, ItemEnchantment.BURNED_DAMAGE_1.id).softenedBy).toBeUndefined();
	});

	it("tells no softening when the weapon only protects from the starting state or softens a loss outside the fights", () => {
		expect(resolveFighterAffection(Effect.BURNING, ItemEnchantment.FROZEN_DAMAGE_1.id).softenedBy).toBeUndefined();
		expect(resolveFighterAffection(Effect.FREEZING, ItemEnchantment.BURNED_DAMAGE_1.id).softenedBy).toBeUndefined();
	});

	it("only starts the fights with fight alterations the fights know", () => {
		for (const affection of Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)) {
			const alterationId = affection.effects.fight?.startingAlteration;
			if (alterationId) {
				expect(FightAlterationDataController.instance.getById(alterationId)?.id).toBe(alterationId);
			}
		}
	});

	it("only lets an affection be protected by the enchantment it declares", () => {
		for (const affection of Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).filter(effect => effect.effects.softening?.protectsFromStartingAlteration)) {
			expect(EnchantmentUtils.getWeaponAlterationEnchantment(affection.effects.softening?.enchantmentId ?? null)?.protectedAlterationId)
				.toBe(affection.effects.fight?.startingAlteration);
		}
	});
});

describe("affections of a player in its fights", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("gives a defender its affection during its normal duration only", () => {
		const waiting = buildPlayer(withAffection(Effect.CONFOUNDED, -HOUR_MS, true));

		expect(getFighterAffection(waiting, ATTACKER, null)?.startingState?.alterationId).toBe(FightConstants.FIGHT_ACTIONS.ALTERATION.STUNNED);
		expect(getFighterAffection(waiting, DEFENDER, null)).toBeNull();
	});

	it("warns of what the affection will do, and of nothing for an affection doing nothing in the fights", () => {
		expect(getFightAffectionWarning(buildPlayer(withAffection(Effect.FREEZING, HOUR_MS)), ItemEnchantment.BURNED_DAMAGE_1.id)?.startingState)
			.toMatchObject({ outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED });
		expect(getFightAffectionWarning(buildPlayer(withAffection(Effect.LOST, HOUR_MS)), null)).toBeUndefined();
		expect(getFightAffectionWarning(buildPlayer(), null)).toBeUndefined();
	});

	it("counts in the fights the background effects a fusion left to the affection that replaced it, never its starting state", () => {
		const famished = buildPlayer({
			...withAffection(Effect.FAMISHED, HOUR_MS),
			affectionInheritedFrom: Effect.WEAKENED.id
		});

		const affection = getFighterAffection(famished, ATTACKER, null);

		expect(affection?.startingState?.alterationId).toBe(Effect.FAMISHED.effects.fight?.startingAlteration);
		expect(affection?.backgroundEffects).toContainEqual({
			effect: FIGHT_BACKGROUND_EFFECTS.HEALING,
			multiplier: Effect.WEAKENED.effects.healingMultiplier
		});
	});

	it("makes a fearful player flee the fights of the events, while it lasts", () => {
		expect(getEventFightFleeingAffection(buildPlayer(withAffection(Effect.SCARED, -HOUR_MS, true)))).toBe(Effect.SCARED);
		expect(getEventFightFleeingAffection(buildPlayer(withAffection(Effect.CONFOUNDED, HOUR_MS)))).toBeNull();
		expect(getEventFightFleeingAffection(buildPlayer())).toBeNull();
	});
});

describe("rebuildFighterAffection", () => {
	it("rebuilds the starting state kept in the logs, with the enchantment that avoided it", () => {
		expect(rebuildFighterAffection(Effect.BURNING.id, FIGHT_STARTING_STATE_OUTCOMES.AVOIDED)).toEqual({
			affectionId: Effect.BURNING.id,
			startingState: {
				alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.BURNED,
				outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED,
				enchantmentId: ItemEnchantment.FROZEN_DAMAGE_1.id
			},
			backgroundEffects: []
		});
		expect(rebuildFighterAffection(Effect.CONFOUNDED.id, FIGHT_STARTING_STATE_OUTCOMES.SET)?.startingState).toEqual({
			alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.STUNNED, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
		});
	});

	it("rebuilds the background effects of an affection without starting state", () => {
		expect(rebuildFighterAffection(Effect.SICK.id, null)).toEqual({
			affectionId: Effect.SICK.id,
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
			}]
		});
	});

	it("rebuilds the heals softened by the weapon when the logs tell it softened the affection", () => {
		expect(rebuildFighterAffection(Effect.FEVERISH.id, FIGHT_STARTING_STATE_OUTCOMES.SET, true)).toMatchObject({
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER
			}],
			softenedBy: ItemEnchantment.FROZEN_DAMAGE_1.id
		});
		expect(rebuildFighterAffection(Effect.FEVERISH.id, FIGHT_STARTING_STATE_OUTCOMES.SET)).toMatchObject({
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: AlterationConstants.SICK_HEALING_MULTIPLIER
			}]
		});
		expect(rebuildFighterAffection(Effect.SICK.id, null, true)?.softenedBy).toBeUndefined();
	});

	it("rebuilds no starting state the logs do not tell, and an avoided one without the enchantment the affection does not declare", () => {
		expect(rebuildFighterAffection(Effect.CONFOUNDED.id, null)).toBeNull();
		expect(rebuildFighterAffection(Effect.CONFOUNDED.id, FIGHT_STARTING_STATE_OUTCOMES.AVOIDED)?.startingState).toEqual({
			alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.STUNNED, outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED
		});
	});

	it("rebuilds nothing for an affection doing nothing, an activity or an unknown id", () => {
		expect(rebuildFighterAffection(Effect.LOST.id, null)).toBeNull();
		expect(rebuildFighterAffection(Effect.OCCUPIED.id, null)).toBeNull();
		expect(rebuildFighterAffection("unknown", FIGHT_STARTING_STATE_OUTCOMES.SET)).toBeNull();
	});
});
