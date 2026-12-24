import {
	describe, expect, it
} from "vitest";
import { Effect } from "../../src/types/Effect";
import { ItemEnchantment } from "../../src/types/ItemEnchantment";
import {
	ACTIVITY_EXITS, AFFECTION_MINIMUM_DURATION_TRIGGERS, ALTERATION_REMEDIES, ALTERATION_SLOTS, AlterationConstants, COOKED_REMEDIES
} from "../../src/constants/AlterationConstants";
import { FightConstants } from "../../src/constants/FightConstants";

describe("Effect", () => {
	it("finds an effect by its id", () => {
		const effect = Effect.getById("jailed");

		expect(effect).toBe(Effect.JAILED);
		expect(effect?.id).toBe("jailed");
		expect(effect?.timeMinutes).toBe(1440);
		expect(effect?.v4Id).toBe(":lock:");
	});

	it("returns null for an unknown id", () => {
		expect(Effect.getById("unknown")).toBeNull();
	});

	it("lists every effect with a distinct id", () => {
		const all = [...Effect.getAll()];

		expect(all).toContain(Effect.NOT_STARTED);
		expect(all).toContain(Effect.FISHED);
		expect(all).toHaveLength(Object.values(Effect).filter(value => value instanceof Effect).length);
	});
});

describe("Effect slots", () => {
	it("puts every alteration in its slot", () => {
		expect(Effect.getAllOfSlot(ALTERATION_SLOTS.ACTIVITY).map(effect => effect.id).sort()).toEqual([
			"feetHurt",
			"fished",
			"jailed",
			"occupied",
			"sleeping",
			"working"
		]);
		expect(Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).map(effect => effect.id).sort()).toEqual([
			"astray",
			"burning",
			"confounded",
			"deadDrunk",
			"drunk",
			"famished",
			"feverish",
			"freezing",
			"hurt",
			"hypothermia",
			"infectedWound",
			"injured",
			"lost",
			"scared",
			"sick",
			"slow",
			"soaked",
			"starving",
			"terrified",
			"tired",
			"weakened",
			"wellFed"
		]);
		expect(Effect.getAllOfSlot(ALTERATION_SLOTS.STATE)).toEqual([Effect.NOT_STARTED, Effect.DEAD, Effect.NO_EFFECT]);
	});

	it("tells activities from affections", () => {
		expect(Effect.OCCUPIED.isActivity()).toBe(true);
		expect(Effect.OCCUPIED.isAffection()).toBe(false);
		expect(Effect.HURT.isAffection()).toBe(true);
		expect(Effect.HURT.isActivity()).toBe(false);
		expect(Effect.DEAD.isActivity()).toBe(false);
		expect(Effect.DEAD.isAffection()).toBe(false);
	});

	it("only announces the end of the alterations the player lives", () => {
		const silentEnds = [...Effect.getAll()].filter(effect => !effect.announcesEnd).map(effect => effect.id).sort();

		expect(silentEnds).toEqual([
			"dead",
			"feetHurt",
			"fished",
			"none",
			"notStarted",
			"occupied",
			"working"
		]);
	});
});

describe("Effect remedies", () => {
	it("cures an affection only with its own remedies", () => {
		expect(Effect.HURT.isCuredBy(ALTERATION_REMEDIES.BED)).toBe(true);
		expect(Effect.HURT.isCuredBy(ALTERATION_REMEDIES.MEAL)).toBe(false);
		expect(Effect.STARVING.isCuredBy(ALTERATION_REMEDIES.MEAL)).toBe(true);
		expect(Effect.STARVING.isCuredBy(ALTERATION_REMEDIES.BED)).toBe(false);
		expect(Effect.LOST.isCuredBy(ALTERATION_REMEDIES.CITY_ARRIVAL)).toBe(true);
		expect(Effect.DRUNK.isCuredBy(ALTERATION_REMEDIES.SLEEP)).toBe(true);
		expect(Effect.BURNING.isCuredBy(ALTERATION_REMEDIES.BED)).toBe(false);
		expect(Effect.SICK.isCuredBy(COOKED_REMEDIES.HERBAL_TEA)).toBe(true);
		expect(Effect.SICK.isCuredBy(COOKED_REMEDIES.HOT_SOUP)).toBe(false);
	});

	it("cures nothing of a beneficial affection, and only the full stomach is one", () => {
		const beneficial = Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).filter(affection => affection.isBeneficial);

		expect(beneficial).toEqual([Effect.WELL_FED]);
		for (const remedy of [...Object.values(ALTERATION_REMEDIES), ...Object.values(COOKED_REMEDIES)]) {
			expect(Effect.WELL_FED.isCuredBy(remedy), remedy).toBe(false);
		}
	});

	it("dries a soaked character with a bed or a hot soup", () => {
		expect(Effect.SOAKED.remedies).toEqual([ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HOT_SOUP]);
		expect(Effect.SOAKED.effects.fight?.startingAlteration).toBe(FightConstants.FIGHT_ACTIONS.ALTERATION.SOAKED);
	});

	it("cures every harmful affection with the guild bonus, and no activity with a remedy", () => {
		for (const affection of Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).filter(effect => !effect.isBeneficial)) {
			expect(affection.isCuredBy(ALTERATION_REMEDIES.GUILD_BONUS)).toBe(true);
		}
		expect(Effect.SLEEPING.isCuredBy(ALTERATION_REMEDIES.GUILD_BONUS)).toBe(false);
		expect(Effect.SLEEPING.isCuredBy(ALTERATION_REMEDIES.BED)).toBe(false);
	});

	it("lets the tokens skip occupied, working, fishing and sore feet only", () => {
		const skippedByTokens = Effect.getAllOfSlot(ALTERATION_SLOTS.ACTIVITY)
			.filter(activity => activity.allowsExit(ACTIVITY_EXITS.TOKENS))
			.map(activity => activity.id)
			.sort();

		expect(skippedByTokens).toEqual([
			"feetHurt",
			"fished",
			"occupied",
			"working"
		]);
		expect(Effect.JAILED.allowsExit(ACTIVITY_EXITS.GUILD_BONUS)).toBe(false);
		expect(Effect.JAILED.allowsExit(ACTIVITY_EXITS.UNLOCK)).toBe(true);
		expect(Effect.SLEEPING.allowsExit(ACTIVITY_EXITS.GUILD_BONUS)).toBe(true);
	});

	it("gives health back during the sleep only", () => {
		const restoring = Effect.getAllOfSlot(ALTERATION_SLOTS.ACTIVITY).filter(activity => activity.healthRatioPerHour > 0);

		expect(restoring).toEqual([Effect.SLEEPING]);
		expect(Effect.SLEEPING.healthRatioPerHour).toBe(AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR);
	});

	it("cures drunk and confounded at the natural end of the sleep", () => {
		expect(Effect.SLEEPING.naturalEndRemedy).toBe(ALTERATION_REMEDIES.SLEEP);
		expect(Effect.OCCUPIED.naturalEndRemedy).toBeUndefined();
		const curedBySleep = Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)
			.filter(affection => affection.remedies.includes(ALTERATION_REMEDIES.SLEEP))
			.map(affection => affection.id)
			.sort();

		expect(curedBySleep).toEqual([
			"astray",
			"confounded",
			"deadDrunk",
			"drunk"
		]);
	});

	it("gives no remedy nor effect to an activity, and no exit to an affection", () => {
		expect(Effect.OCCUPIED.remedies).toEqual([]);
		expect(Effect.OCCUPIED.effects).toEqual({});
		expect(Effect.HURT.exits).toEqual([]);
	});
});

describe("Effect minimum duration", () => {
	it("keeps a random destination until the next destination choice, every other affection until the end of the next event", () => {
		expect(Effect.LOST.minimumDurationTrigger).toBe(AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE);
		expect(Effect.HURT.minimumDurationTrigger).toBe(AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END);
		expect(Effect.SCARED.minimumDurationTrigger).toBe(AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END);
	});
});

describe("Effect fights", () => {
	const fightAlterationIds: string[] = Object.values(FightConstants.FIGHT_ACTIONS.ALTERATION);

	it("starts the fights with the fight alteration matching each affection", () => {
		const startingAlterations = Object.fromEntries(Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)
			.filter(affection => affection.effects.fight?.startingAlteration)
			.map(affection => [affection.id, affection.effects.fight?.startingAlteration]));

		expect(startingAlterations).toEqual({
			astray: "stunned",
			burning: "burned",
			confounded: "stunned",
			deadDrunk: "sleeping",
			famished: "weak",
			feverish: "confused",
			freezing: "frozen",
			hypothermia: "frozen",
			infectedWound: "poisoned",
			injured: "bleeding",
			scared: "stunned",
			slow: "slowed",
			soaked: "soaked",
			starving: "weak",
			terrified: "paralyzed",
			tired: "slowed",
			weakened: "weak"
		});
	});

	it("only starts the fights with fight alterations that exist", () => {
		for (const affection of Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)) {
			const startingAlteration = affection.effects.fight?.startingAlteration;
			if (startingAlteration) {
				expect(fightAlterationIds).toContain(startingAlteration);
			}
		}
	});

	it("lets a weapon enchantment of the opposite element protect from a burn, a freeze and an infection only, never a fusion of the cold", () => {
		const protecting = Object.fromEntries(Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)
			.filter(affection => affection.effects.softening?.protectsFromStartingAlteration)
			.map(affection => [affection.id, affection.effects.softening?.enchantmentId]));

		expect(protecting).toEqual({
			burning: ItemEnchantment.FROZEN_DAMAGE_1.id,
			freezing: ItemEnchantment.BURNED_DAMAGE_1.id,
			infectedWound: ItemEnchantment.POISONED_DAMAGE_1.id
		});
	});

	it("makes the drunk fight harder but weaker in defense, and the fearful flee the fights of the events", () => {
		expect(Effect.DRUNK.effects.fight?.attackMultiplier).toBeGreaterThan(1);
		expect(Effect.DRUNK.effects.fight?.defenseMultiplier).toBeLessThan(1);
		const fleeing = Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).filter(affection => affection.effects.fight?.fleesEventFights);

		expect(fleeing).toEqual([Effect.SCARED, Effect.TERRIFIED]);
	});

	it("does nothing in the fights of a lost player", () => {
		expect(Effect.LOST.effects.fight).toBeUndefined();
	});
});

describe("Effect fusions", () => {
	it("cures a whole fusion with its own remedies and one part of it with the remedies of the other part", () => {
		expect(Effect.INFECTED_WOUND.isCuredBy(COOKED_REMEDIES.HEALING_BALM)).toBe(true);
		expect(Effect.INFECTED_WOUND.partialCureOf(COOKED_REMEDIES.HEALING_BALM)).toBeNull();
		expect(Effect.INFECTED_WOUND.isCuredBy(COOKED_REMEDIES.HERBAL_TEA)).toBe(true);
		expect(Effect.INFECTED_WOUND.partialCureOf(COOKED_REMEDIES.HERBAL_TEA)).toBe(Effect.HURT);
		expect(Effect.FEVERISH.partialCureOf(ALTERATION_REMEDIES.MEAL)).toBe(Effect.SICK);
		expect(Effect.ASTRAY.partialCureOf(ALTERATION_REMEDIES.CITY_ARRIVAL)).toBe(Effect.CONFOUNDED);
		expect(Effect.ASTRAY.isCuredBy(COOKED_REMEDIES.HOT_SOUP)).toBe(false);
	});

	it("only the severe injury can be fully cured by taking two doses of the same remedy", () => {
		const doubleDoses = [...Effect.getAll()].flatMap(effect => Object.values(COOKED_REMEDIES)
			.filter(remedy => effect.canFinishWithSecondDose(remedy)).map(remedy => [effect.id, remedy]));
		expect(doubleDoses).toEqual([[Effect.INJURED.id, COOKED_REMEDIES.HEALING_BALM]]);
		expect(Effect.INJURED.partialCureOf(COOKED_REMEDIES.HEALING_BALM)).toBe(Effect.HURT);
		expect(Effect.INJURED.partialCureOf(ALTERATION_REMEDIES.BED)).toBeNull();
		expect(Effect.FEVERISH.partialCureOf(COOKED_REMEDIES.HOT_SOUP)).toBe(Effect.SICK);
		expect(Effect.WEAKENED.partialCureOf(COOKED_REMEDIES.HOT_SOUP)).toBe(Effect.SICK);
		for (const effect of [Effect.STARVING, Effect.FAMISHED, Effect.FREEZING, Effect.HYPOTHERMIA]) {
			expect(effect.isCuredBy(COOKED_REMEDIES.HOT_SOUP)).toBe(true);
			expect(effect.partialCureOf(COOKED_REMEDIES.HOT_SOUP)).toBeNull();
		}
	});

	it("lists the remedies curing a whole fusion before those curing one part", () => {
		expect(Effect.INFECTED_WOUND.remedies).toEqual([
			ALTERATION_REMEDIES.BED,
			COOKED_REMEDIES.HEALING_BALM,
			COOKED_REMEDIES.HERBAL_TEA
		]);
	});

	it("puts a dead drunk character to sleep, dizzy at the end of the sleep and still drunk when woken up early", () => {
		expect(Effect.DEAD_DRUNK.fallsAsleep).toEqual({
			minutes: AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES,
			wokenEarlyAs: Effect.DRUNK
		});
		expect(Effect.DEAD_DRUNK.partialCureOf(ALTERATION_REMEDIES.SLEEP)).toBe(Effect.CONFOUNDED);
		expect(Effect.DEAD_DRUNK.timeMinutes).toBe(AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES + Effect.CONFOUNDED.timeMinutes);
		expect(Effect.DRUNK.fallsAsleep).toBeUndefined();
	});

	it("lasts, applied directly, as long as its two parts fused: the longest plus half of the other", () => {
		expect(Effect.FAMISHED.timeMinutes).toBe(Effect.STARVING.timeMinutes * 1.5);
		expect(Effect.INFECTED_WOUND.timeMinutes).toBe(Effect.SICK.timeMinutes + Effect.HURT.timeMinutes / 2);
		expect(Effect.TERRIFIED.timeMinutes).toBe(Math.round(Effect.SCARED.timeMinutes * 1.5));
	});

	it("tells the fusions from the affections", () => {
		expect(Effect.FAMISHED.isFusion).toBe(true);
		expect(Effect.INJURED.isFusion).toBe(true);
		expect(Effect.STARVING.isFusion).toBe(false);
		expect(Effect.TIRED.isFusion).toBe(false);
	});
});

describe("Effect inheritance", () => {
	it("keeps the effects of the replaced fusion the affection does not have", () => {
		expect(Effect.INFECTED_WOUND.effectsWithInheritance([Effect.INJURED])).toMatchObject({
			fragile: true,
			healingMultiplier: AlterationConstants.SICK_HEALING_MULTIPLIER,
			maxHealthRatio: AlterationConstants.INJURED_MAX_HEALTH_RATIO,
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.INFECTED_WOUND
		});
		expect(Effect.TERRIFIED.effectsWithInheritance([Effect.ASTRAY]).masksChoices).toBe(true);
		expect(Effect.INJURED.effectsWithInheritance([Effect.HYPOTHERMIA]).spreadHealthLossRatio).toBe(AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.HYPOTHERMIA);
	});

	it("keeps the fight effects of the replaced fusion but never its starting alteration nor its softening", () => {
		const effects = Effect.INFECTED_WOUND.effectsWithInheritance([Effect.FAMISHED, Effect.FEVERISH]);

		expect(effects.fight).toEqual({
			startingAlteration: Effect.INFECTED_WOUND.effects.fight?.startingAlteration,
			speedMultiplier: AlterationConstants.FAMISHED_SPEED_MULTIPLIER
		});
		expect(effects.softening).toBe(Effect.INFECTED_WOUND.effects.softening);
		expect(Effect.INJURED.effectsWithInheritance([Effect.HYPOTHERMIA]).softening).toBeUndefined();
		expect(Effect.INJURED.effectsWithInheritance([Effect.HYPOTHERMIA]).fight).toEqual(Effect.INJURED.effects.fight);
	});

	it("lets the most recent replaced fusion win when two of them do the same", () => {
		expect(Effect.HURT.effectsWithInheritance([Effect.FAMISHED, Effect.WEAKENED]).spreadHealthLossRatio).toBe(AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.FAMISHED);
		expect(Effect.HURT.effectsWithInheritance([Effect.WEAKENED, Effect.FAMISHED]).spreadHealthLossRatio).toBe(AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.WEAKENED);
		expect(Effect.HURT.effectsWithInheritance([])).toEqual(Effect.HURT.effects);
	});
});

describe("Effect softening", () => {
	it("softens an affection with the weapon enchantment of the opposite element only", () => {
		expect(Effect.BURNING.softeningFor(ItemEnchantment.FROZEN_DAMAGE_1.id)?.spreadHealthLossMultiplier).toBe(AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING);
		expect(Effect.BURNING.softeningFor(ItemEnchantment.BURNED_DAMAGE_1.id)).toBeNull();
		expect(Effect.FREEZING.softeningFor(ItemEnchantment.BURNED_DAMAGE_1.id)?.protectsFromStartingAlteration).toBe(true);
		expect(Effect.HYPOTHERMIA.softeningFor(ItemEnchantment.BURNED_DAMAGE_1.id)?.protectsFromStartingAlteration).toBeUndefined();
		expect(Effect.FEVERISH.softeningFor(ItemEnchantment.FROZEN_DAMAGE_1.id)?.healingMultiplier).toBe(AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER);
		expect(Effect.INFECTED_WOUND.softeningFor(ItemEnchantment.POISONED_DAMAGE_1.id)?.protectsFromStartingAlteration).toBe(true);
	});

	it("halves the spread health loss or betters the healing, without touching the other effects", () => {
		expect(Effect.BURNING.effectsSoftenedBy(Effect.BURNING.effects, ItemEnchantment.FROZEN_DAMAGE_1.id).spreadHealthLossRatio)
			.toBe(AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING * AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING);
		expect(Effect.FEVERISH.effectsSoftenedBy(Effect.FEVERISH.effects, ItemEnchantment.FROZEN_DAMAGE_1.id)).toEqual({
			...Effect.FEVERISH.effects,
			healingMultiplier: AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER
		});
		expect(Effect.INFECTED_WOUND.effectsSoftenedBy(Effect.INFECTED_WOUND.effects, ItemEnchantment.POISONED_DAMAGE_1.id)).toEqual(Effect.INFECTED_WOUND.effects);
		expect(Effect.FREEZING.effectsSoftenedBy({ fragile: true }, ItemEnchantment.BURNED_DAMAGE_1.id)).toEqual({ fragile: true });
		expect(Effect.BURNING.effectsSoftenedBy(Effect.BURNING.effects, null)).toBe(Effect.BURNING.effects);
	});

	it("softens nothing without a weapon enchantment, nor an affection without softening", () => {
		expect(Effect.BURNING.softeningFor(null)).toBeNull();
		expect(Effect.BURNING.softeningFor("unknown")).toBeNull();
		expect(Effect.HURT.softeningFor(ItemEnchantment.FROZEN_DAMAGE_1.id)).toBeNull();
	});
});
