import {
	render, screen
} from "@testing-library/react-native";
import { Text } from "react-native";
import { SwipeBack } from "@/src/design/SwipeBack";

function touchAt(pageX: number): object {
	return {
		nativeEvent: {
			pageX, touches: []
		},
		touchHistory: {
			touchBank: [], numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: 0
		}
	};
}

describe("back gesture of a full screen", () => {
	it("takes a thumb laid on the blank margin at once, or the native window keeps it for itself (#5303)", async () => {
		await render(<SwipeBack onClose={jest.fn()}><Text>page</Text></SwipeBack>);
		const { onStartShouldSetResponder } = screen.getByTestId("swipe-back").props;
		expect(onStartShouldSetResponder(touchAt(10))).toBe(true);
		expect(onStartShouldSetResponder(touchAt(200))).toBe(false);
	});
});
