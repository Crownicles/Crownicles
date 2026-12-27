import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { ReactNode } from "react";
import * as ReactNative from "react-native";
import {
	CITY_DATA_KINDS, CITY_REACTION_KINDS, CityMobileSnapshot
} from "ws-packets/src/fromServer/collectors";
import type { CityMenuData } from "@/src/collectors/CityCollector";
import {
	CityWithWayOut, WayOutAtTheEnd
} from "@/src/collectors/CityWayOut";
import {
	TabBarSpaceProvider, useTabBarSpace
} from "@/src/design/TabBarSpace";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string, options?: object): string => options ? `${key} ${JSON.stringify(options)}` : key } }));

const TAB_BAR = 100;

function city(reactions: string[], snapshot?: CityMobileSnapshot): CityMenuData {
	return {
		data: {
			type: CITY_DATA_KINDS.CITY,
			data: {
				mapTypeId: "ci", mapLocationId: 1, availableServices: [], ...snapshot ? { snapshot } : {}
			}
		},
		reactions: reactions.map(type => ({
			type, data: {}
		}))
	} as CityMenuData;
}

function Room(): ReactNode {
	return <ReactNative.Text testID="room">{useTabBarSpace()}</ReactNative.Text>;
}

async function renderCity(collector: CityMenuData, pending = false): Promise<jest.Mock> {
	const onChoose = jest.fn();
	await render(<TabBarSpaceProvider space={TAB_BAR}><CityWithWayOut collector={collector} pending={pending} onChoose={onChoose}><Room /></CityWithWayOut></TabBarSpaceProvider>);
	return onChoose;
}

describe("way out of a city", () => {
	const usual = ReactNative.Dimensions.get("window");
	afterEach(() => ReactNative.Dimensions.set({ window: usual }));

	it("leaves with the reaction the server gave, wherever it stands in the list", async () => {
		const onChoose = await renderCity(city([CITY_REACTION_KINDS.HOME_MENU, CITY_REACTION_KINDS.EXIT]));
		await fireEvent.press(screen.getByRole("button", { name: "app:city.resumeRoad" }));
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("tells the points the stay already guarantees", async () => {
		await renderCity(city([CITY_REACTION_KINDS.EXIT], { minimumCityStayScore: 42 }));
		expect(screen.getByText("app:city.subtitles.exitStayScore {\"count\":42}")).toBeTruthy();
	});

	it("keeps room under the page for the button as well as the tab bar", async () => {
		await renderCity(city([CITY_REACTION_KINDS.EXIT]));
		expect(screen.getByTestId("room").props.children).toBeGreaterThan(TAB_BAR);
	});

	it("waits at the end of the page in a very large text, with the points of the stay", async () => {
		ReactNative.Dimensions.set({ window: {
			...ReactNative.Dimensions.get("window"), fontScale: 2
		} });
		const collector = city([CITY_REACTION_KINDS.EXIT], { minimumCityStayScore: 42 });
		const onChoose = await renderCity(collector);
		expect(screen.queryByText("app:city.resumeRoad")).toBeNull();
		expect(screen.getByTestId("room").props.children).toBe(TAB_BAR);
		await render(<WayOutAtTheEnd collector={collector} pending={false} onChoose={onChoose} />);
		expect(screen.getByText(/exitStayScore/u)).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "app:city.resumeRoad" }));
		expect(onChoose).toHaveBeenCalledWith(0);
	});

	it("does not leave twice while the answer is on its way", async () => {
		await renderCity(city([CITY_REACTION_KINDS.EXIT]), true);
		expect(screen.getByRole("button", { name: "app:city.resumeRoad" })).toBeDisabled();
	});

	it("draws no button when the server offers no way out", async () => {
		await renderCity(city([CITY_REACTION_KINDS.HOME_MENU]));
		expect(screen.queryByText("app:city.resumeRoad")).toBeNull();
		expect(screen.getByTestId("room").props.children).toBe(TAB_BAR);
	});
});
