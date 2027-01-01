import { useState } from "react";
import {
	Pressable, Text
} from "react-native";
import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { useLayout } from "@/src/design/Layout";
import {
	SplitView, usePaneRoot
} from "@/src/design/SplitView";

jest.mock("@/src/design/Layout", () => ({
	...jest.requireActual("@/src/design/Layout"), useLayout: jest.fn()
}));

function turn(panes: boolean): void {
	jest.mocked(useLayout).mockReturnValue({
		rail: true, panes
	});
}

/** A page that says whether it offers a way back, and keeps something the player did. */
function Detail(): React.JSX.Element {
	const root = usePaneRoot();
	const [touched, setTouched] = useState(false);
	return <Pressable onPress={(): void => setTouched(true)}>
		<Text>{root ? "no way back" : "way back"}</Text>
		<Text>{touched ? "touched" : "untouched"}</Text>
	</Pressable>;
}

function view(props: Partial<React.ComponentProps<typeof SplitView>> = {}): React.JSX.Element {
	return <SplitView main={<Text>city</Text>} detail={<Detail />} placeholder={<Text>map</Text>} {...props} />;
}

describe("SplitView", () => {
	it("shows the placeholder only beside the page, until something is opened", async () => {
		turn(true);
		const { rerender } = await render(view({ detail: null }));
		expect(screen.getByText("map")).toBeOnTheScreen();

		await rerender(view());
		expect(screen.queryByText("map")).toBeNull();
		expect(screen.getByText("city")).toBeOnTheScreen();

		turn(false);
		await rerender(view({ detail: null }));
		expect(screen.queryByText("map")).toBeNull();
	});

	it("offers a way back over the page, and beside it only for a page opened from another one", async () => {
		turn(false);
		const { rerender } = await render(view());
		expect(screen.getByText("way back")).toBeOnTheScreen();

		turn(true);
		await rerender(view());
		expect(screen.getByText("no way back")).toBeOnTheScreen();

		await rerender(view({ nested: true }));
		expect(screen.getByText("way back")).toBeOnTheScreen();
	});

	it("keeps what the player was doing when the tablet is turned", async () => {
		turn(true);
		const { rerender } = await render(view());
		await fireEvent.press(screen.getByText("untouched"));

		turn(false);
		await rerender(view());
		expect(screen.getByText("touched")).toBeOnTheScreen();
	});
});
