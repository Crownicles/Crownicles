import "react-native-gesture-handler/jestSetup";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	Dimensions, Image, StyleSheet
} from "react-native";
import { State } from "react-native-gesture-handler";
import {
	fireGestureHandler, getByGestureTestId
} from "react-native-gesture-handler/jest-utils";
import * as Reanimated from "react-native-reanimated";
import { QueryClient } from "@tanstack/react-query";
import { GameClient } from "@/src/networking/GameClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { GameQueryProvider } from "@/src/store/GameQueryProvider";
import { MapViewer } from "@/src/components/MapViewer";
import {
	WorldMap, WorldMapContent
} from "@/src/components/WorldMap";
import { MapRes } from "ws-packets/src/fromServer/report/MapRes";

jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

const MAP = Object.assign(new MapRes(), {
	mapId: 10,
	mapType: "ci",
	hasArrived: false,
	imageUrl: "https://crownicles.com/map-fr.jpg",
	fallbackImageUrl: "https://crownicles.com/map-en.jpg",
	cities: [
		{
			id: "city", mapLocationId: 10, services: ["blacksmith"], shops: ["generalShop"]
		}
	]
});

async function openMapViewer(): Promise<void> {
	await render(<MapViewer uri={MAP.imageUrl} ratio={1} onClose={jest.fn()} onError={jest.fn()} />);
	await fireEvent(screen.getByTestId("map-stage"), "layout", { nativeEvent: { layout: {
		width: 400, height: 400
	} } });
}

describe("world map", () => {
	beforeEach(() => {
		jest.spyOn(Image, "getSize").mockImplementation((_uri, success) => {
			success(4096, 2744);
			return Promise.resolve({
				width: 4096, height: 2744
			});
		});
	});
	afterEach(() => jest.restoreAllMocks());
	it.each([
		{
			name: "keeps the map in place when one finger leaves a pinch",
			gestures: [
				{
					state: State.ACTIVE, numberOfPointers: 2, scale: 3, focalX: 200, focalY: 200
				},
				{
					state: State.ACTIVE, numberOfPointers: 1, scale: 3, focalX: 280, focalY: 200
				},
				{
					state: State.END, numberOfPointers: 1, scale: 3, focalX: 280, focalY: 200
				}
			],
			targets: [
				3,
				0,
				0
			]
		},
		{
			name: "keeps the same map point under a moving pinch",
			gestures: [
				{
					state: State.ACTIVE, numberOfPointers: 2, scale: 2, focalX: 240, focalY: 220
				},
				{
					state: State.ACTIVE, numberOfPointers: 2, scale: 3, focalX: 260, focalY: 230
				},
				{
					state: State.END, numberOfPointers: 1, scale: 3, focalX: 260, focalY: 230
				}
			],
			targets: [
				3,
				60,
				30
			]
		}
	])("$name", async ({
		gestures, targets
	}): Promise<void> => {
		const spring = jest.spyOn(Reanimated, "withSpring");
		await openMapViewer();
		await act(() => fireGestureHandler(getByGestureTestId("map-pinch"), [
			{
				state: State.BEGAN, numberOfPointers: 2, scale: 1, focalX: 200, focalY: 200
			},
			{
				state: State.ACTIVE, numberOfPointers: 2, scale: 1, focalX: 200, focalY: 200
			},
			...gestures
		]));
		expect(spring.mock.calls.map(([target]) => target)).toEqual(targets);
	});
	it.each([
		{
			name: "finished", state: State.END, decays: 2
		},
		{
			name: "cancelled", state: State.CANCELLED, decays: 0
		},
		{
			name: "failed", state: State.FAILED, decays: 0
		}
	])("only flings a successful pan ($name)", async ({
		state, decays
	}) => {
		const decay = jest.spyOn(Reanimated, "withDecay");
		await openMapViewer();
		await act(() => fireGestureHandler(getByGestureTestId("map-pan"), [
			{
				state: State.BEGAN, numberOfPointers: 1, translationX: 0, translationY: 0
			},
			{
				state: State.ACTIVE, numberOfPointers: 1, translationX: 0, translationY: 0
			},
			{
				state: State.ACTIVE, numberOfPointers: 1, translationX: 40, translationY: 20
			},
			{
				state, numberOfPointers: state === State.END ? 0 : 2, translationX: 40, translationY: 20, velocityX: 900, velocityY: 300
			}
		]));
		expect(decay).toHaveBeenCalledTimes(decays);
	});
	it("measures the image without relying on a native-only load event", async () => {
		await render(<WorldMapContent packet={MAP} />);
		expect(Image.getSize).toHaveBeenCalledWith(MAP.imageUrl, expect.any(Function), expect.any(Function));
		expect(StyleSheet.flatten(screen.getByLabelText("app:map.image").props.style).aspectRatio).toBe(4096 / 2744);
	});
	it("leaves room for the destinations on a tablet held sideways", async () => {
		const portrait = Dimensions.get("window");
		Dimensions.set({ window: {
			width: 1280, height: 800, scale: 2, fontScale: 1
		} });
		await render(<WorldMapContent packet={MAP} />);
		Dimensions.set({ window: portrait });
		const { maxWidth } = StyleSheet.flatten(screen.getByRole("button", { name: "app:map.expand" }).props.style);
		expect(maxWidth / (8192 / 5488)).toBeLessThan(400);
	});

	it("renders the server map and names the place, without listing cities", async () => {
		await render(<WorldMapContent packet={MAP} />);
		expect(screen.getByLabelText("app:map.image").props.source).toEqual({ uri: MAP.imageUrl });
		expect(screen.getByText("models:map_locations.10.name")).toBeTruthy();
		expect(screen.getByText("app:map.destination")).toBeTruthy();
		expect(screen.queryByText(/commands:report.city/)).toBeNull();
	});
	it.each([
		{
			name: "a map still in the cache", cached: true
		},
		{
			name: "a map never seen", cached: false
		}
	])("asks the server once on opening $name: the campaign only counts what Core sees", async ({ cached }) => {
		const answer = {
			kind: "answer" as const, packet: MAP
		};
		const request = jest.spyOn(GameClient, "request").mockResolvedValue(answer);
		const client = new QueryClient({ defaultOptions: { queries: {
			staleTime: 30_000, gcTime: Infinity, retry: false
		} } });
		if (cached) {
			client.setQueryData(gameKey(GAME_ENTITIES.MAP), answer);
		}
		await render(<GameQueryProvider client={client}><WorldMap /></GameQueryProvider>);
		expect(await screen.findByText("models:map_locations.10.name")).toBeTruthy();
		expect(request).toHaveBeenCalledTimes(1);
		client.clear();
	});
	it("tries the server fallback then offers retry when both images fail", async () => {
		await render(<WorldMapContent packet={MAP} />);
		await fireEvent(screen.getByLabelText("app:map.image"), "error");
		expect(screen.getByLabelText("app:map.image").props.source).toEqual({ uri: MAP.fallbackImageUrl });
		await fireEvent(screen.getByLabelText("app:map.image"), "error");
		expect(screen.getByText("app:map.imageError")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:common.retry"));
		expect(screen.getByLabelText("app:map.image").props.source).toEqual({ uri: MAP.imageUrl });
	});
});
