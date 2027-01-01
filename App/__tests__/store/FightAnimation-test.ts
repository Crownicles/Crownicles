import {
	act, renderHook
} from "@testing-library/react-native";
import { Animated } from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import {
	remainingMotion, useFightAnimation
} from "@/src/store/useFightAnimation";
import {
	FIGHT_SPEEDS, FightSpeed
} from "@/src/display/FightMotion";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFightSpeed } from "@/src/store/useFightSpeed";

jest.mock("@react-native-async-storage/async-storage", () => ({
	getItem: jest.fn().mockResolvedValue(null), setItem: jest.fn().mockResolvedValue(undefined)
}));
const RECORD: FightLogRecord = {
	sequence: 1,
	entry: {
		fightId: "animation", fighter: { isSelf: true }, fightActionId: "simpleAttack", status: "normal"
	}
};

describe("combat animation timing", () => {
	it("persists the settings selection for the next combat", async () => {
		jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(null);
		const preference = await renderHook(useFightSpeed);
		expect(preference.result.current.speed).toBe(FIGHT_SPEEDS.NORMAL);
		await act(() => preference.result.current.setSpeed(FIGHT_SPEEDS.FAST));
		expect(AsyncStorage.setItem).toHaveBeenCalledWith("combat-animation-speed", FIGHT_SPEEDS.FAST);
		await preference.unmount();
		jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(FIGHT_SPEEDS.FAST);
		const combat = await renderHook(useFightSpeed);
		expect(combat.result.current.speed).toBe(FIGHT_SPEEDS.FAST);
	});
	beforeEach(() => {
		jest.spyOn(Animated, "timing").mockReturnValue({
			start: jest.fn(), stop: jest.fn(), reset: jest.fn()
		});
	});
	afterEach(() => jest.restoreAllMocks());
	it.each([
		[
			"simpleAttack",
			1560,
			780
		], [
			"heavyAttack",
			1840,
			920
		]
	])("doubles %s by default and preserves its old speed in fast mode", async (actionId, normal, fast) => {
		const record = {
			...RECORD,
			entry: {
				...RECORD.entry, fightActionId: actionId
			}
		};
		const callbacks = {
			onImpact: jest.fn(), onComplete: jest.fn()
		};
		const { rerender } = await renderHook((speed: FightSpeed) => useFightAnimation(record, callbacks, false, speed), { initialProps: FIGHT_SPEEDS.NORMAL as FightSpeed });
		expect(Animated.timing).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ duration: normal }));
		await rerender(FIGHT_SPEEDS.FAST);
		expect(Animated.timing).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ duration: fast }));
	});
	it("accelerates the remaining motion without repeating an impact", async () => {
		const callbacks = {
			onImpact: jest.fn(), onComplete: jest.fn()
		};
		const {
			result, rerender
		} = await renderHook((speed: FightSpeed) => useFightAnimation(RECORD, callbacks, false, speed), { initialProps: FIGHT_SPEEDS.NORMAL as FightSpeed });
		await act(() => result.current.progress.setValue(0.6));
		expect(callbacks.onImpact).toHaveBeenCalledTimes(1);
		await rerender(FIGHT_SPEEDS.FAST);
		expect(Animated.timing).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ duration: 312 }));
		await act(() => result.current.progress.setValue(0.9));
		expect(callbacks.onImpact).toHaveBeenCalledTimes(1);
	});
	it("plays a critical in slow motion from its impact on, except when motion is reduced", async () => {
		const callbacks = {
			onImpact: jest.fn(), onComplete: jest.fn()
		};
		const critical = {
			...RECORD,
			entry: {
				...RECORD.entry, status: "critical"
			}
		};
		await renderHook(() => useFightAnimation(critical, callbacks, false));
		const [, config] = jest.mocked(Animated.timing).mock.lastCall!;
		expect((config as Animated.TimingAnimationConfig).duration).toBeGreaterThan(1560 * 1.5);
		await renderHook(() => useFightAnimation(critical, callbacks, true));
		expect(Animated.timing).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ duration: 120 }));
	});
	it.each([
		0,
		0.5,
		0.9
	])("follows a slowed motion without a jump from %s to its end", from => {
		const {
			length, easing
		} = remainingMotion(from, 4);
		expect(easing(0)).toBeCloseTo(0);
		expect(easing(1)).toBeCloseTo(1);
		const steps = Array.from({ length: 50 }, (_, index) => easing((index + 1) / 50) - easing(index / 50));
		expect(Math.min(...steps)).toBeGreaterThan(0);
		expect(length).toBeGreaterThanOrEqual(1 - from - Number.EPSILON);
	});
	it("spends less time on a pet than on a move", async () => {
		const record = {
			...RECORD,
			entry: {
				...RECORD.entry,
				pet: {
					typeId: 1, nickname: "Milo", rarity: 1, sex: "m" as const, loveLevel: 5, force: 10, feedDelay: 0, iridescent: false
				}
			}
		};
		await renderHook(() => useFightAnimation(record, {
			onImpact: jest.fn(), onComplete: jest.fn()
		}, false));
		expect(jest.mocked(Animated.timing).mock.lastCall![1].duration).toBeLessThan(1560);
	});
	it("keeps reduced motion short regardless of the speed setting", async () => {
		await renderHook(() => useFightAnimation(RECORD, {
			onImpact: jest.fn(), onComplete: jest.fn()
		}, true));
		expect(Animated.timing).toHaveBeenLastCalledWith(expect.any(Animated.Value), expect.objectContaining({ duration: 120 }));
	});
});
