import {
	describe, expect, it
} from "vitest";
import { Effect } from "../../src/types/Effect";
import {
	ACTIVITY_FAMILIES, AFFECTION_BLOCKING_FLAGS, BLOCKABLE_ACTIONS, BlockableAction
} from "../../src/constants/AlterationBlockingConstants";
import {
	familyRefuses, getRefusingFlag
} from "../../src/utils/AlterationBlockingUtils";

const A = BLOCKABLE_ACTIONS;

/**
 * The inventory of #5194 (« Ce que chaque altération permet »): for each action, whether sleeping, jailed and the busy
 * activities (occupied, working, fished, sore feet) refuse it. The affections are checked by their flags below
 */
const INVENTORY: [BlockableAction, { asleep: boolean; lockedUp: boolean; busy: boolean }][] = [
	[A.CONSULT, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.SETTINGS, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.LEAGUE_REWARD, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.PET_EXPEDITION_RETURN, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.REPORT, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.RESPAWN, {
		asleep: false, lockedUp: false, busy: false
	}],
	[A.GUILD_MANAGEMENT, {
		asleep: true, lockedUp: false, busy: false
	}],
	[A.CITY, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.NOTARY_PURCHASE, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.DRINK, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.SIMPLE_GESTURES, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.PET_FEED, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.PET_TRANSFER, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.PET_HANDLING, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.GARDEN, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.GUILD_CREATION, {
		asleep: true, lockedUp: true, busy: false
	}],
	[A.PET_SALE, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.CLASS_CHANGE, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.UNLOCK, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.RANKED_FIGHT, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.FRIENDLY_FIGHT, {
		asleep: true, lockedUp: true, busy: true
	}],
	[A.JOIN_BOAT, {
		asleep: true, lockedUp: true, busy: true
	}]
];

const BUSY_ACTIVITIES = [
	Effect.OCCUPIED,
	Effect.WORKING,
	Effect.FISHED,
	Effect.FEET_HURT
];

describe("The inventory of what each alteration allows", () => {
	it("lists every action once", () => {
		expect(INVENTORY.map(([action]) => action).sort()).toEqual(Object.values(BLOCKABLE_ACTIONS).sort());
	});

	it.each(INVENTORY)("%s: sleeping, jailed and the busy activities refuse it as the inventory says", (action, expected) => {
		expect(Effect.SLEEPING.refuses(action)).toBe(expected.asleep);
		expect(Effect.JAILED.refuses(action)).toBe(expected.lockedUp);
		for (const busy of BUSY_ACTIVITIES) {
			expect(busy.refuses(action)).toBe(expected.busy);
		}
	});

	it("gives every activity its family", () => {
		expect(Effect.SLEEPING.family).toBe(ACTIVITY_FAMILIES.ASLEEP);
		expect(Effect.JAILED.family).toBe(ACTIVITY_FAMILIES.LOCKED_UP);
		expect(BUSY_ACTIVITIES.map(effect => effect.family)).toEqual(BUSY_ACTIVITIES.map(() => ACTIVITY_FAMILIES.BUSY));
		expect(Effect.getAll().filter(effect => effect.isActivity() && effect.family === undefined).toArray()).toEqual([]);
	});

	it("lets the states and an affection without a blocking flag do anything by action", () => {
		for (const action of Object.values(BLOCKABLE_ACTIONS)) {
			expect(Effect.DEAD.refuses(action)).toBe(false);
			expect(Effect.NO_EFFECT.refuses(action)).toBe(false);
			expect(Effect.HURT.refuses(action)).toBe(false);
			expect(Effect.SICK.refuses(action)).toBe(false);
			expect(Effect.STARVING.refuses(action)).toBe(false);
		}
	});
});

describe("The thematic blocks of the affections", () => {
	const refusedBy = (effect: Effect): BlockableAction[] => Object.values(BLOCKABLE_ACTIONS).filter(action => effect.refuses(action));

	it("refuses only /fight and /joinboat to a fearful affection", () => {
		expect(refusedBy(Effect.SCARED)).toEqual([A.RANKED_FIGHT, A.JOIN_BOAT]);
		expect(Effect.SCARED.getRefusingFlag(A.RANKED_FIGHT)).toBe(AFFECTION_BLOCKING_FLAGS.FEARFUL);
	});

	it("refuses only /joinboat to a disoriented affection", () => {
		expect(refusedBy(Effect.LOST)).toEqual([A.JOIN_BOAT]);
		expect(Effect.LOST.getRefusingFlag(A.JOIN_BOAT)).toBe(AFFECTION_BLOCKING_FLAGS.DISORIENTED);
	});

	it("refuses to an impaired judgement what has to be signed, never the city itself", () => {
		expect(refusedBy(Effect.DRUNK).sort()).toEqual([
			A.CLASS_CHANGE,
			A.GUILD_CREATION,
			A.NOTARY_PURCHASE,
			A.PET_SALE
		].sort());
		expect(Effect.DRUNK.getRefusingFlag(A.CITY)).toBeNull();
	});

	it("reads the flags of the effects, so that a fusion declaring them refuses the same", () => {
		expect(getRefusingFlag({
			fearful: true, disoriented: true
		}, A.JOIN_BOAT)).toBe(AFFECTION_BLOCKING_FLAGS.FEARFUL);
		expect(getRefusingFlag({ disoriented: true }, A.RANKED_FIGHT)).toBeNull();
		expect(getRefusingFlag({ hungry: true }, A.PET_FEED)).toBeNull();
		expect(getRefusingFlag({ fearful: false }, A.RANKED_FIGHT)).toBeNull();
		expect(getRefusingFlag({}, A.JOIN_BOAT)).toBeNull();
	});

	it("refuses nothing by family to a state or an affection", () => {
		expect(familyRefuses(undefined, A.CITY)).toBe(false);
		expect(familyRefuses(ACTIVITY_FAMILIES.BUSY, A.DRINK)).toBe(false);
		expect(familyRefuses(ACTIVITY_FAMILIES.LOCKED_UP, A.DRINK)).toBe(true);
	});
});
