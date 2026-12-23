import React from "react";
import {
	Appearance, Text, useColorScheme
} from "react-native";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	getItem, setItem
} from "expo-secure-store";
import { PALETTES } from "@/src/design/Theme";
import {
	createStyles, resolveScheme, ThemeRoot, useTheme
} from "@/src/design/ThemeContext";
import {
	storedThemePreference, THEME_PREFERENCES
} from "@/src/design/ThemePreference";

jest.mock("expo-secure-store", () => ({
	getItem: jest.fn(() => null), setItem: jest.fn()
}));
jest.mock("expo-system-ui", () => ({ setBackgroundColorAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({
	__esModule: true, default: jest.fn(() => "light")
}));

const mockedGetItem = jest.mocked(getItem);
const useSampleStyles = createStyles(colors => ({ label: { color: colors.ink } }));

/** A mounted screen: its state must survive a change of theme, which a reload would wipe. */
function Sample(): React.ReactNode {
	const styles = useSampleStyles();
	const theme = useTheme();
	const [presses, setPresses] = React.useState(0);
	return <>
		<Text testID="label" style={styles.label} onPress={(): void => setPresses(count => count + 1)}>{`presses ${presses}`}</Text>
		<Text onPress={(): void => theme.setPreference(THEME_PREFERENCES.DARK)}>dark</Text>
	</>;
}

/** WCAG relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string): number {
	const [
		red,
		green,
		blue
	] = [
		1,
		3,
		5
	].map(start => {
		const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
	const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

/** The least contrast WCAG AA asks of small text. */
const READABLE = 4.5;

describe.each(Object.entries(PALETTES))("the %s palette", (_scheme, palette) => {
	it.each([
		[
			"muted", [
				"paper",
				"wash",
				"blueWash",
				"redWash"
			]
		],
		["blueInk", ["paper", "blueWash"]],
		["paper", ["blueInk", "redInk"]],
		[
			"goldInk", [
				"paper",
				"wash",
				"goldWash"
			]
		],
		[
			"redInk", [
				"paper",
				"wash",
				"redWash"
			]
		],
		[
			"greenInk", [
				"paper",
				"wash",
				"greenWash"
			]
		],
		["mutedOnInk", ["ink"]]
	] as const)("keeps %s readable as small text", (ink, grounds) => {
		for (const ground of grounds) {
			expect(contrast(palette[ink], palette[ground])).toBeGreaterThanOrEqual(READABLE);
		}
	});
});

describe("theme", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
	});

	it("follows the system unless the player chose a palette", () => {
		expect(resolveScheme(THEME_PREFERENCES.SYSTEM, "dark")).toBe(THEME_PREFERENCES.DARK);
		expect(resolveScheme(THEME_PREFERENCES.SYSTEM, null)).toBe(THEME_PREFERENCES.LIGHT);
		expect(resolveScheme(THEME_PREFERENCES.LIGHT, "dark")).toBe(THEME_PREFERENCES.LIGHT);
		expect(resolveScheme(THEME_PREFERENCES.DARK, "light")).toBe(THEME_PREFERENCES.DARK);
	});

	it("falls back to the system when nothing valid was stored", () => {
		mockedGetItem.mockReturnValueOnce("sepia");
		expect(storedThemePreference()).toBe(THEME_PREFERENCES.SYSTEM);
		mockedGetItem.mockImplementationOnce(() => {
			throw new Error("keychain locked");
		});
		expect(storedThemePreference()).toBe(THEME_PREFERENCES.SYSTEM);
	});

	it("repaints the mounted screen in place when the player picks another palette, and keeps the choice", async () => {
		await render(<ThemeRoot><Sample /></ThemeRoot>);
		expect(screen.getByTestId("label")).toHaveStyle({ color: PALETTES.light.ink });
		await fireEvent.press(screen.getByTestId("label"));

		await fireEvent.press(screen.getByText("dark"));

		expect(screen.getByTestId("label")).toHaveStyle({ color: PALETTES.dark.ink });
		expect(screen.getByText("presses 1")).toBeTruthy();
		expect(setItem).toHaveBeenCalledWith("themePreference", THEME_PREFERENCES.DARK);
		expect(Appearance.setColorScheme).toHaveBeenLastCalledWith(THEME_PREFERENCES.DARK);
	});

	it("follows a change of the device scheme without remounting when left to the system", async () => {
		const view = await render(<ThemeRoot><Sample /></ThemeRoot>);
		await fireEvent.press(screen.getByTestId("label"));
		jest.mocked(useColorScheme).mockReturnValue("dark");

		await act(async () => view.rerender(<ThemeRoot><Sample /></ThemeRoot>));

		expect(screen.getByTestId("label")).toHaveStyle({ color: PALETTES.dark.ink });
		expect(screen.getByText("presses 1")).toBeTruthy();
	});
});
