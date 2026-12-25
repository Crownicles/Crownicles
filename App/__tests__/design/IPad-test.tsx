import { useState } from "react";
import {
	Dimensions, Platform, StyleSheet, Text, TextInput
} from "react-native";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	EdgeInsets, SafeAreaInsetsContext
} from "react-native-safe-area-context";
import * as SafeArea from "react-native-safe-area-context";
import { SideRail } from "@/src/components/SideRail";
import { GuildCreation } from "@/src/components/Guild";
import { guildFoundingDraft } from "@/src/store/GuildFoundingDraft";
import { BottomSheet } from "@/src/design/BottomSheet";
import {
	CONTENT_WIDTH, RAIL_WIDTH, SHEET_WIDTH, useLayout
} from "@/src/design/Layout";
import { Screen } from "@/src/design/Primitives";
import { SplitView } from "@/src/design/SplitView";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: (): object => ({
	track: jest.fn(), open: [], react: jest.fn(), isAnswerPending: (): boolean => false
}) }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

/** An iPad has no notch: its clock takes 24 points, 32 on the latest ones, and its home bar 20. */
const IPAD_INSETS: EdgeInsets = {
	top: 32, right: 0, bottom: 20, left: 0
};

async function hold(width: number, height: number): Promise<void> {
	const size = {
		width, height, scale: 2, fontScale: 1
	};
	await act(async () => Dimensions.set({
		window: size, screen: size
	}));
}

function LayoutName(): React.JSX.Element {
	const {
		rail, panes
	} = useLayout();
	return <Text>{panes ? "two pages" : rail ? "one page" : "phone"}</Text>;
}

function Typing(): React.JSX.Element {
	const [text, setText] = useState("");
	return <TextInput testID="field" value={text} onChangeText={setText} />;
}

describe("on an iPad", () => {
	beforeEach(() => jest.spyOn(SafeArea, "useSafeAreaInsets").mockReturnValue(IPAD_INSETS));
	afterEach(() => {
		jest.restoreAllMocks();
		guildFoundingDraft.forget();
	});

	it.each([
		{
			device: "iPad mini", width: 744, height: 1_133, upright: "one page", aside: "two pages"
		},
		{
			device: "iPad", width: 820, height: 1_180, upright: "one page", aside: "two pages"
		},
		{
			device: "iPad Pro 13", width: 1_024, height: 1_366, upright: "two pages", aside: "two pages"
		}
	])("$device takes the layout of each way it is held", async ({
		width, height, upright, aside
	}) => {
		expect(Platform.OS).toBe("ios");
		await hold(width, height);
		await render(<LayoutName />);
		expect(screen.getByText(upright)).toBeOnTheScreen();
		await hold(height, width);
		expect(screen.getByText(aside)).toBeOnTheScreen();
	});

	it("is a phone in a window sharing the screen with another app", async () => {
		await hold(507, 1_133);
		await render(<LayoutName />);
		expect(screen.getByText("phone")).toBeOnTheScreen();
	});

	it("keeps the page open and what is typed in it when it turns, or when its window shrinks", async () => {
		await hold(744, 1_133);
		await render(<SplitView main={<Text>home</Text>} detail={<Typing />} placeholder={<Text>map</Text>} />);
		await fireEvent.changeText(screen.getByTestId("field"), "Aurore");
		for (const [width, height] of [
			[1_133, 744],
			[507, 1_133],
			[744, 1_133]
		]) {
			await hold(width, height);
			expect(screen.getByTestId("field")).toHaveProp("value", "Aurore");
		}
	});

	it("keeps the name of the guild being founded although its page is drawn anew", async () => {
		const first = await render(<GuildCreation />);
		await fireEvent.changeText(screen.getByLabelText("app:guild.name"), "Aurore");
		await first.unmount();
		await render(<GuildCreation />);
		expect(screen.getByLabelText("app:guild.name")).toHaveProp("value", "Aurore");
	});

	it("starts the rail under the clock and ends it over the home bar", async () => {
		await render(<SafeAreaInsetsContext.Provider value={IPAD_INSETS}>
			<SideRail tabs={[]} focused="" held={false} identity={<Text>Wilfried</Text>} onSelect={jest.fn()} onSettings={jest.fn()} />
		</SafeAreaInsetsContext.Provider>);
		const rail = screen.getByTestId("side-rail");
		expect(StyleSheet.flatten(rail.props.style).width).toBe(RAIL_WIDTH);
		const content = StyleSheet.flatten(screen.getByTestId("side-rail-content").props.contentContainerStyle);
		expect(content.paddingTop).toBeGreaterThan(IPAD_INSETS.top);
		expect(content.paddingBottom).toBeGreaterThan(IPAD_INSETS.bottom);
	});

	it("keeps texts and sheets to a width that reads well", async () => {
		await hold(1_366, 1_024);
		await render(<>
			<Screen><Text>story</Text></Screen>
			<BottomSheet onClose={jest.fn()} testID="sheet"><Text>details</Text></BottomSheet>
		</>);
		expect(StyleSheet.flatten(screen.getByTestId("sheet").props.style)).toMatchObject({
			maxWidth: SHEET_WIDTH, alignSelf: "center"
		});
		expect(CONTENT_WIDTH).toBeLessThan(1_366 - RAIL_WIDTH);
	});
});
