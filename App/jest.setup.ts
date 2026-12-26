import type { EffectCallback } from "react";
import { clearTestQueryClients } from "./src/testing/testUtils";
import { fakeGameRules } from "./src/testing/fakeGameRules";
import { loadGameRules } from "./src/rules/GameRules";

// Outside the app shell no assets bundle is downloaded: screens read the rules a server would send.
loadGameRules(fakeGameRules);

jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

// Tests render screens outside the app shell, where the real provider would have no window to measure.
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

// Screens are also rendered outside the router, where focus has no meaning: run the effect once.
jest.mock("expo-router", () => ({
	...jest.requireActual("expo-router"),
	useFocusEffect: (effect: EffectCallback): void => jest.requireActual("react").useEffect(effect, [effect])
}));

// The test renderer has no app state nor window transitions to wait for: windows open as asked (NativeWindow-test covers the wait).
jest.mock("@/src/design/NativeWindow", () => ({ NativeWindow: jest.requireActual("react-native").Modal }));

// The volume is read by a native module the test environment does not link: the phone is never muted here.
jest.mock("react-native-volume-manager", () => ({ getVolume: jest.fn(() => Promise.resolve({ volume: 1 })) }));

// The tests read the game in French, whatever the language of the machine running them.
jest.mock("expo-localization", () => ({ getLocales: jest.fn(() => [{ languageCode: "fr" }]) }));

// Neither is the audio player: sounds and music are asked for, and nothing is heard.
jest.mock("expo-audio", () => ({
	setAudioModeAsync: jest.fn(() => Promise.resolve()),
	createAudioPlayer: jest.fn(() => ({
		volume: 1, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), addListener: jest.fn(), remove: jest.fn()
	}))
}));

// Reanimated drives its values from a native worklet runtime the test environment does not have.
jest.mock("react-native-reanimated", () => {
	const { View } = jest.requireActual("react-native");
	return {
		__esModule: true,
		default: {
			View,
			createAnimatedComponent: (component: unknown) => component
		},
		useSharedValue: (initial: unknown) => {
			const shared = {
				value: initial,
				get: (): unknown => shared.value,
				set: (next: unknown): void => {
					shared.value = next;
				}
			};
			return shared;
		},
		useAnimatedStyle: (style: () => object) => style(),
		withTiming: (value: unknown) => value,
		withSpring: (value: unknown) => value,
		withDecay: () => 0,
		cancelAnimation: () => undefined,

		// What Gesture Handler asks Reanimated for to bind its gestures; the tests fire the gesture callbacks themselves.
		isSharedValue: () => false,
		useEvent: () => undefined,
		useComposedEventHandler: () => undefined
	};
});

afterEach((): void => {
	clearTestQueryClients();
});

/** React Native's own mocks have the width of a small tablet, which lays the app out differently. */
const PHONE = {
	width: 390, height: 844
} as const;

// They also pretend the phone doubles every text; the tests read the sizes as written.
beforeEach(() => {
	const {
		Dimensions, PixelRatio
	} = jest.requireActual("react-native");
	jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(1);
	Dimensions.set({
		window: {
			...Dimensions.get("window"), ...PHONE, fontScale: 1
		},
		screen: {
			...Dimensions.get("screen"), ...PHONE, fontScale: 1
		}
	});
});
