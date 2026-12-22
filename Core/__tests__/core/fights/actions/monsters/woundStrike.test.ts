import {
	afterEach, describe, expect, it, vi
} from "vitest";
import woundStrike from "../../../../../src/core/fights/actions/interfaces/monsters/woundStrike";
import { FightAlterations } from "../../../../../src/core/fights/actions/FightAlterations";
import { FightAlterationDataController } from "../../../../../src/data/FightAlteration";
import { FightActionResult } from "../../../../../../Lib/src/types/FightActionResult";
import { FightActionStatus } from "../../../../../../Lib/src/types/FightActionStatus";
import {
	fixFightRandomness, FightRolls
} from "../FightRandomness";
import { TestFighter } from "../players/TestFighter";

function strike(alterationId: string | null, rolls: FightRolls = {}): {
	result: FightActionResult; target: TestFighter;
} {
	fixFightRandomness(rolls);
	const target = new TestFighter();
	target.alteration = alterationId ? FightAlterationDataController.instance.getById(alterationId)! : null;
	return {
		result: woundStrike(new TestFighter(), target, {} as never, 1, {} as never), target
	};
}

describe("wound strike", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("hits half as hard again a target weakened by an alteration, and tells it", () => {
		const { result: normal } = strike(null);
		expect(normal.damages).toBeGreaterThan(0);
		expect(normal.customMessage).toBeFalsy();
		for (const alteration of [FightAlterations.BLEEDING, FightAlterations.BURNED, FightAlterations.STUNNED]) {
			const { result } = strike(alteration);
			expect(Math.abs(result.damages! - normal.damages! * 1.5)).toBeLessThanOrEqual(1);
			expect(result.customMessage).toBe(true);
		}
	});

	it("takes no advantage of a target that concentrates or protects itself", () => {
		const { result: normal } = strike(null);
		for (const alteration of [FightAlterations.CONCENTRATED, FightAlterations.PROTECTED]) {
			const { result } = strike(alteration);
			expect(result.damages).toBe(normal.damages);
			expect(result.customMessage).toBeFalsy();
		}
	});

	it("sometimes opens a wound on a healthy target", () => {
		expect(strike(null).target.alteration).toBeNull();
		const {
			result, target
		} = strike(null, { bool: probability => probability === 0.25 });
		expect(target.alteration?.id).toBe(FightAlterations.BLEEDING);
		expect(result.alterations).toEqual([expect.objectContaining({ alteration: FightAlterations.BLEEDING, selfTarget: false })]);
	});

	it("neither wounds nor tells anything when it misses", () => {
		for (const alteration of [null, FightAlterations.BLEEDING]) {
			const { result } = strike(alteration, {
				secondaryEffectRoll: 5, bool: true
			});
			expect(result.attackStatus).toBe(FightActionStatus.MISSED);
			expect(result.customMessage).toBeFalsy();
			expect(result.alterations ?? []).toEqual([]);
		}
	});
});
