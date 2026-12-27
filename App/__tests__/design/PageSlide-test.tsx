import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	AccessibilityInfo, Animated, BackHandler, Text
} from "react-native";
import { DetailScreen } from "@/src/design/DetailScreen";
import { useLayout } from "@/src/design/Layout";
import { SwipeBack } from "@/src/design/SwipeBack";

jest.mock("@/src/design/Layout", () => ({
	...jest.requireActual<typeof import("@/src/design/Layout")>("@/src/design/Layout"), useLayout: jest.fn(() => ({ panes: false }))
}));

type Way = {
	to: unknown; end: (finished: boolean) => Promise<void>;
};

describe("a page laid over another one (#5303)", () => {
	/** Every movement asked for, ended by hand. */
	let ways: Way[];
	const onClose = jest.fn();
	const page = (overlay = true): Promise<unknown> => render(<DetailScreen overlay={overlay} title="Missions" eyebrow="" onClose={onClose}><Text>content</Text></DetailScreen>);
	const back = (): Promise<void> => fireEvent.press(screen.getByText("Retour"));

	beforeEach(() => {
		ways = [];
		onClose.mockClear();
		jest.mocked(useLayout).mockReturnValue({ panes: false } as ReturnType<typeof useLayout>);
		jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
		jest.spyOn(Animated, "spring").mockImplementation((_value, { toValue }) => ({
			start: (done): void => {
				ways.push({
					to: toValue, end: (finished): Promise<void> => act(async () => done?.({ finished }))
				});
			},
			stop: jest.fn(),
			reset: jest.fn()
		}));
	});

	afterEach(() => jest.restoreAllMocks());

	it("comes in, and only closes once it has gone, however many times it is asked to", async () => {
		await page();
		expect(ways.map(way => way.to)).toEqual([0]);

		await back();
		await back();
		expect(ways).toHaveLength(2);
		expect(ways[1].to).toBeGreaterThan(0);
		expect(onClose).not.toHaveBeenCalled();

		await ways[1].end(true);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("goes the same way with the back button of Android", async () => {
		const listen = jest.spyOn(BackHandler, "addEventListener");
		await page();
		await act(async () => {
			(listen.mock.calls.at(-1)?.[1] as (() => void) | undefined)?.();
		});
		await ways[1].end(true);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("stays when a finger catches it on its way out, and can be left again", async () => {
		await page();
		await back();
		await ways[1].end(false);
		expect(onClose).not.toHaveBeenCalled();
		await back();
		expect(ways).toHaveLength(3);
	});

	it.each([
		{
			label: "the phone wants no movement", setUp: (): unknown => jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true), overlay: true, comesIn: true
		},
		{
			label: "it stands beside the page it was opened from",
			setUp: (): unknown => jest.mocked(useLayout).mockReturnValue({ panes: true } as ReturnType<typeof useLayout>),
			overlay: true,
			comesIn: false
		},
		{
			label: "it is a route, which the phone moves itself", setUp: (): unknown => undefined, overlay: false, comesIn: false
		}
	])("closes at once when $label", async ({
		setUp, overlay, comesIn
	}) => {
		setUp();
		await page(overlay);

		// The preference is only known after the first drawing: a movement already begun is cut short.
		expect(ways).toHaveLength(comesIn ? 1 : 0);
		await back();
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(ways).toHaveLength(comesIn ? 1 : 0);
	});

	it("cannot be left while it is held", async () => {
		const listen = jest.spyOn(BackHandler, "addEventListener");
		await render(<SwipeBack overlay held onClose={onClose}><Text>content</Text></SwipeBack>);
		await act(async () => {
			(listen.mock.calls.at(-1)?.[1] as (() => void) | undefined)?.();
		});
		expect(ways.map(way => way.to)).toEqual([0]);
		expect(onClose).not.toHaveBeenCalled();
	});
});
