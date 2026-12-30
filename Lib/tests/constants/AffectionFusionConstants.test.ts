import {
	describe, expect, it
} from "vitest";
import { Effect } from "../../src/types/Effect";
import {
	AFFECTION_FUSIONS, findAffectionFusion, FUSION_DURATIONS
} from "../../src/constants/AffectionFusionConstants";
import {
	ALTERATION_REMEDIES, ALTERATION_SLOTS, COOKED_REMEDIES
} from "../../src/constants/AlterationConstants";

const affections = Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION);

function pairKey(first: Effect, second: Effect): string {
	return [first.id, second.id].sort().join("+");
}

describe("findAffectionFusion", () => {
	it("finds the result of two affections in any order", () => {
		expect(findAffectionFusion(Effect.HURT, Effect.SICK)?.result).toBe(Effect.INFECTED_WOUND);
		expect(findAffectionFusion(Effect.SICK, Effect.HURT)?.result).toBe(Effect.INFECTED_WOUND);
		expect(findAffectionFusion(Effect.HURT, Effect.HURT)?.result).toBe(Effect.INJURED);
	});

	it("finds nothing for two affections that do not combine", () => {
		expect(findAffectionFusion(Effect.HURT, Effect.LOST)).toBeNull();
		expect(findAffectionFusion(Effect.TIRED, Effect.SLOW)).toBeNull();
		expect(findAffectionFusion(Effect.FAMISHED, Effect.SICK)).toBeNull();
	});

	it("is symmetric for every pair of affections", () => {
		for (const first of affections) {
			for (const second of affections) {
				expect(findAffectionFusion(first, second)).toBe(findAffectionFusion(second, first));
			}
		}
	});
});

describe("AFFECTION_FUSIONS", () => {
	it("lists every pair once", () => {
		const keys = AFFECTION_FUSIONS.map(({ parts }) => pairKey(parts[0], parts[1]));

		expect(new Set(keys).size).toBe(keys.length);
	});

	it("only combines affections into an affection", () => {
		for (const fusion of AFFECTION_FUSIONS) {
			expect([...fusion.parts, fusion.result].every(effect => effect.isAffection())).toBe(true);
		}
	});

	it("never adds a third floor: a fusion only combines with an affection, into a single affection", () => {
		for (const { parts } of AFFECTION_FUSIONS) {
			const fusedParts = parts.filter(part => part.isFusion && part !== Effect.INJURED);

			expect(fusedParts.length).toBeLessThanOrEqual(1);
		}
	});

	it("makes every fusion from two affections", () => {
		const madeFromTwoAffections = new Set(AFFECTION_FUSIONS
			.filter(({ parts }) => parts.every(part => !part.isFusion))
			.map(({ result }) => result));

		for (const affection of affections.filter(effect => effect.isFusion)) {
			expect(madeFromTwoAffections.has(affection), affection.id).toBe(true);
		}
	});

	it("gives a fixed duration to the liquid courage, to the dead drunk sleep and to the water on a burn only", () => {
		const fixedDurations = AFFECTION_FUSIONS
			.filter(fusion => fusion.duration === FUSION_DURATIONS.RESULT)
			.map(({ parts }) => pairKey(parts[0], parts[1]))
			.sort();

		expect(fixedDurations).toEqual(["burning+soaked", "drunk+drunk", "drunk+scared", "drunk+terrified"]);
	});

	it("relieves the player on purpose with the liquid courage and the water on a burn only", () => {
		const reliefs = AFFECTION_FUSIONS.filter(fusion => fusion.relief);

		expect(reliefs.map(({ parts }) => pairKey(parts[0], parts[1])).sort()).toEqual(["burning+soaked", "drunk+scared", "drunk+terrified"]);
		expect(reliefs.every(({ parts, result }) => parts.includes(result))).toBe(true);
	});
});

describe("Partial cures", () => {
	it("leave one of the affections the fusion is made of, except the dizziness after the dead drunk sleep", () => {
		expect(Effect.DEAD_DRUNK.partialCureOf(ALTERATION_REMEDIES.SLEEP)).toBe(Effect.CONFOUNDED);
		for (const fusion of affections.filter(affection => affection !== Effect.DEAD_DRUNK)) {
			const madeOf = new Set(AFFECTION_FUSIONS
				.filter(({ result }) => result === fusion)
				.flatMap(({ parts }) => [...parts]));
			for (const remedy of fusion.remedies) {
				const left = fusion.partialCureOf(remedy);
				if (left) {
					expect(madeOf.has(left), `${fusion.id} cured by ${remedy}`).toBe(true);
				}
			}
		}
	});

	it("leave an untreated part, except for a severe injury which needs a second balm", () => {
		for (const fusion of affections) {
			for (const remedy of fusion.remedies) {
				const left = fusion.partialCureOf(remedy);
				if (left && fusion !== Effect.DEAD_DRUNK) {
					const needsSecondDose = fusion === Effect.INJURED && remedy === COOKED_REMEDIES.HEALING_BALM;
					expect(left.isCuredBy(remedy), `${fusion.id} cured by ${remedy}`).toBe(needsSecondDose);
				}
			}
		}
	});
});
