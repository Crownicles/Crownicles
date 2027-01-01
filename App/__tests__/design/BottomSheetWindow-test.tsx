import {
	act, render
} from "@testing-library/react-native";
import { ReactNode } from "react";
import {
	Animated, ModalProps, Platform, Text
} from "react-native";
import { BottomSheet } from "@/src/design/BottomSheet";

const mockWindows: ModalProps[] = [];
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));
jest.mock("@/src/design/NativeWindow", () => ({
	NativeWindow: (props: ModalProps): ReactNode => {
		mockWindows.push(props);
		return props.children;
	}
}));

describe("the window of a bottom sheet", () => {
	beforeEach(() => {
		mockWindows.length = 0;
		jest.spyOn(Animated, "spring").mockReturnValue({
			start: (finished?: (result: { finished: boolean }) => void): void => finished?.({ finished: true }), stop: jest.fn(), reset: jest.fn()
		} as unknown as Animated.CompositeAnimation);
	});
	afterEach(() => jest.restoreAllMocks());

	/** Every animation the window was given, from its opening to its closing. */
	async function animationsOfAWholeLife(): Promise<Set<ModalProps["animationType"]>> {
		await render(<BottomSheet onClose={jest.fn()}><Text>Buy?</Text></BottomSheet>);
		await act(async () => mockWindows.at(-1)?.onShow?.({} as never));
		await act(async () => mockWindows.at(-1)?.onRequestClose?.({} as never));
		return new Set(mockWindows.map(window => window.animationType));
	}

	it("keeps one animation on Android, which rebuilds and reopens a window whose animation changes", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		expect(await animationsOfAWholeLife()).toEqual(new Set(["none"]));
	});

	it("fades away on iOS once it has settled", async () => {
		expect(await animationsOfAWholeLife()).toEqual(new Set(["none", "fade"]));
	});
});

const SECONDS_PER_FRAME = 1 / 60;
const STEPS_PER_FRAME = 100;

/** How long the platform runs a spring before it calls it ended, with the thresholds React Native falls back on. */
function secondsToSettle(spring: Animated.SpringAnimationConfig, distance: number): number {
	const {
		stiffness = 100, damping = 10, mass = 1, restDisplacementThreshold = 0.001, restSpeedThreshold = 0.001
	} = spring;
	const step = SECONDS_PER_FRAME / STEPS_PER_FRAME;
	let position = distance;
	let speed = 0;
	let frames = 0;
	do {
		for (let i = 0; i < STEPS_PER_FRAME; i++) {
			speed += (-stiffness * position - damping * speed) / mass * step;
			position += speed * step;
		}
		frames++;
	} while (Math.abs(position) > restDisplacementThreshold || Math.abs(speed) > restSpeedThreshold);
	return frames * SECONDS_PER_FRAME;
}

describe("the time a bottom sheet takes to settle", () => {
	afterEach(() => jest.restoreAllMocks());

	it("ends as soon as the sheet looks still, as a press is dropped until then", async () => {
		mockWindows.length = 0;
		const spring = jest.spyOn(Animated, "spring");
		await render(<BottomSheet onClose={jest.fn()}><Text>Buy?</Text></BottomSheet>);
		await act(async () => mockWindows.at(-1)?.onShow?.({} as never));
		expect(secondsToSettle(spring.mock.calls[0][1], 850)).toBeLessThan(0.6);
	});
});
