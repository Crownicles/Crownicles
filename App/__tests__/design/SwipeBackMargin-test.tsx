import {
	act, render, screen
} from "@testing-library/react-native";
import {
	Animated, Text
} from "react-native";
import { SwipeBack } from "@/src/design/SwipeBack";

const FRAME_MS = 16;

/** Whether the finger lands on a row, on the blank margin of a page, or on the one of a full-screen window. */
type Landing = "row" | "margin" | "window";

type Point = [number, number];

function touchEvent([x, y]: Point, [previousX, previousY]: Point, [startX, startY]: Point, frame: number): object {
	const now = 1000 + frame * FRAME_MS;
	return {
		nativeEvent: {
			pageX: x, pageY: y, touches: [{}]
		},
		touchHistory: {
			numberActiveTouches: 1,
			indexOfSingleActiveTouch: 0,
			mostRecentTimeStamp: now,
			touchBank: [
				{
					touchActive: true,
					startPageX: startX,
					startPageY: startY,
					startTimeStamp: 1000,
					currentPageX: x,
					currentPageY: y,
					currentTimeStamp: now,
					previousPageX: previousX,
					previousPageY: previousY,
					previousTimeStamp: now - FRAME_MS
				}
			]
		}
	};
}

/** Plays a drag the way React Native offers it to the page: asked at the start, then at each move until the page takes it. */
async function drag(points: Point[], landing: Landing): Promise<{
	closed: boolean; taken: boolean;
}> {
	const onClose = jest.fn();
	await render(<SwipeBack onClose={onClose} ownWindow={landing === "window"}><Text>page</Text></SwipeBack>);
	const handlers = screen.getByTestId("swipe-back").props;
	const [start] = points;
	const first = touchEvent(start, start, start, 0);
	let taken = handlers.onStartShouldSetResponderCapture(first) || landing !== "row" && handlers.onStartShouldSetResponder(first);
	if (taken) {
		handlers.onResponderGrant(first);
	}

	// Nobody took the touch: the window itself has it from now on, and asks nothing more.
	const lost = landing === "window" && !taken;
	let event = first;
	for (let frame = 1; frame < points.length; frame++) {
		event = touchEvent(points[frame], points[frame - 1], start, frame);
		if (taken) {
			await act(() => handlers.onResponderMove(event));
		}
		else if (!lost && handlers.onMoveShouldSetResponderCapture(event)) {
			taken = true;
			handlers.onResponderGrant(event);
		}
	}
	if (taken) {
		await act(() => handlers.onResponderRelease(event));
	}
	return {
		closed: onClose.mock.calls.length > 0, taken
	};
}

function across(...xs: number[]): Point[] {
	return xs.map(x => [x, 300]);
}

describe("back gesture of a page (#5303)", () => {
	beforeEach(() => {
		jest.spyOn(Animated, "timing").mockReturnValue({
			start: callback => callback?.({ finished: true }), stop: jest.fn(), reset: jest.fn()
		});
	});

	const SWIPES: [string, Point[]][] = [
		["a slow one", across(10, 16, 24, 34, 60, 110, 180, 260, 330)],
		["a quick one, far from the edge as soon as it is seen", across(10, 45, 110, 220, 330)],
		["one born at the limit of the edge", across(35, 40, 49, 70, 140, 250, 330)]
	];

	it.each(SWIPES.flatMap(([name, points]) => ([
		"row",
		"margin",
		"window"
	] as const).map(landing => ({
		name, points, landing
	}))))("closes from a $landing: $name", async ({
		points, landing
	}) => {
		expect((await drag(points, landing)).closed).toBe(true);
	});

	it.each<Landing>([
		"row",
		"margin",
		"window"
	])("is not taken from the middle of the page (%s)", async landing => {
		expect((await drag(across(200, 240, 300, 380), landing)).taken).toBe(false);
	});

	it("never holds the finger that scrolls a page from its margin: iOS would stop the list", async () => {
		expect((await drag([
			[12, 600],
			[13, 560],
			[15, 480],
			[40, 300],
			[60, 200]
		], "margin")).taken).toBe(false);
	});
});
