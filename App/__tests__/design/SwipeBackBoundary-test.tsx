import { ReactNode } from "react";
import {
	render, screen
} from "@testing-library/react-native";
import {
	Animated, Text
} from "react-native";
import {
	SwipeBack, SwipeBackBoundary, useSwipeBackOpen
} from "@/src/design/SwipeBack";

const mockFocus = { value: true };
jest.mock("expo-router", () => ({
	useFocusEffect: (effect: () => (() => void) | undefined): void => {
		const focused = mockFocus.value;
		jest.requireActual<typeof import("react")>("react").useEffect(() => focused ? effect() : undefined, [effect, focused]);
	}
}));

function PagingState(): ReactNode {
	return <Text>{useSwipeBackOpen() ? "held" : "free"}</Text>;
}

function TabsWithSubPage(): ReactNode {
	return <SwipeBackBoundary>
		<PagingState />
		<SwipeBack onClose={jest.fn()}><Text>Sub-page</Text></SwipeBack>
	</SwipeBackBoundary>;
}

describe("tab paging under a sub-page", () => {
	afterEach(() => {
		mockFocus.value = true;
	});

	it.each([
		{
			label: "on screen", focused: true, paging: "held"
		},
		{
			label: "left open in another tab", focused: false, paging: "free"
		}
	])("is held only by a sub-page $label", async ({
		focused, paging
	}) => {
		mockFocus.value = focused;
		await render(<TabsWithSubPage />);
		expect(screen.getByText(paging)).toBeTruthy();
	});

	it("puts a page dragged away back in its place when a tab shows it again", async () => {
		const setValue = jest.spyOn(Animated.Value.prototype, "setValue");
		mockFocus.value = false;
		const view = await render(<TabsWithSubPage />);
		expect(setValue).not.toHaveBeenCalled();
		mockFocus.value = true;
		await view.rerender(<TabsWithSubPage />);
		expect(setValue).toHaveBeenCalledWith(0);
		setValue.mockRestore();
	});
});
