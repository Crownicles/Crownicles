import { ReactNode } from "react";
import {
	Pressable, Text
} from "react-native";
import {
	act, fireEvent
} from "@testing-library/react-native";
import {
	router, Stack
} from "expo-router";
import {
	renderRouter, screen
} from "expo-router/testing-library";
import { TopTabs } from "expo-router/js-top-tabs";
import {
	useLeaveTabPage, useOpenOtherTabPage
} from "@/src/navigation/TabPages";
import {
	JOURNEY_TABS, JourneyTab
} from "@/src/journey/Journey";

function SubPage({ tab }: { tab: JourneyTab }): ReactNode {
	return <Pressable onPress={useLeaveTabPage(tab)}><Text>back</Text></Pressable>;
}

function PetHome(): ReactNode {
	const open = useOpenOtherTabPage();
	return <Pressable onPress={(): void => open("/guild/shelter")}><Text>visit</Text></Pressable>;
}

const ANCHORED_STACK = {
	// eslint-disable-next-line camelcase -- name imposed by expo-router
	unstable_settings: { anchor: "index" }, default: (): ReactNode => <Stack />
};

const APP = {
	"_layout": (): ReactNode => <TopTabs screenOptions={{ lazy: true }}>
		<TopTabs.Screen name="index" /><TopTabs.Screen name="pet" /><TopTabs.Screen name="guild" /><TopTabs.Screen name="arena" />
	</TopTabs>,
	"index": (): ReactNode => <Text>adventure</Text>,
	"pet/_layout": ANCHORED_STACK,
	"pet/index": PetHome,
	"guild/_layout": ANCHORED_STACK,
	"guild/index": (): ReactNode => <Text>guild</Text>,
	"guild/[page]": (): ReactNode => <SubPage tab={JOURNEY_TABS.GUILD} />,
	"arena/_layout": ANCHORED_STACK,
	"arena/index": (): ReactNode => <Text>arena</Text>,
	"arena/[page]": (): ReactNode => <SubPage tab={JOURNEY_TABS.ARENA} />
};

describe("leaving a page of a tab", () => {
	it("shows the home of its tab when a link opened it alone, instead of sliding back to the adventure", async () => {
		const { getPathname } = await renderRouter(APP, { initialUrl: "/" });
		await act(async () => router.navigate("/arena/classes"));
		expect(getPathname()).toBe("/arena/classes");
		await fireEvent.press(screen.getByText("back"));
		expect(getPathname()).toBe("/arena");
	});

	it("goes back to the page under it", async () => {
		const { getPathname } = await renderRouter(APP, { initialUrl: "/arena" });
		await act(async () => router.push("/arena/classes"));
		await fireEvent.press(screen.getByText("back"));
		expect(getPathname()).toBe("/arena");
	});

	it("returns to the tab that opened it, with the home of its own tab left under it", async () => {
		const { getPathname } = await renderRouter(APP, { initialUrl: "/pet" });
		await fireEvent.press(screen.getByText("visit"));
		expect(getPathname()).toBe("/guild/shelter");
		await fireEvent.press(screen.getByText("back"));
		expect(getPathname()).toBe("/pet");
	});
});
