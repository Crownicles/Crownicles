import {
	describe, expect, it
} from "vitest";
import { Effect } from "../../src/types/Effect";
import {
	ACTIVITY_EXITS, AFFECTION_MINIMUM_DURATION_TRIGGERS, ALTERATION_REMEDIES, ALTERATION_SLOTS, AlterationConstants, COOKED_REMEDIES
} from "../../src/constants/AlterationConstants";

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
			"burning",
			"confounded",
			"drunk",
			"freezing",
			"hurt",
			"injured",
			"lost",
			"scared",
			"sick",
			"starving"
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
		expect(Effect.SICK.isCuredBy(COOKED_REMEDIES.STEW)).toBe(false);
	});

	it("cures every affection with the guild bonus, and no activity with a remedy", () => {
		for (const affection of Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION)) {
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

		expect(curedBySleep).toEqual(["confounded", "drunk"]);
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
