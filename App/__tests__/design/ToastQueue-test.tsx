import React from "react";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import { Toast } from "@/src/design/Sections";

jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: (): object => ({
	top: 0, bottom: 0, left: 0, right: 0
}) }));

const TOAST_MS = 4_000;

/** Two parts of the app that know nothing of each other, each with messages to give. */
function Teller({ messages }: { messages: string[] }): React.ReactNode {
	const [left, setLeft] = React.useState(messages);
	const [message] = left;
	return message ? <Toast title={message} onDismiss={(): void => setLeft(queued => queued.slice(1))} /> : null;
}

describe("toasts asked for at the same time", () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it("shows one at a time, each for its full time", async () => {
		await render(<><Teller messages={["level"]} /><Teller messages={["notification"]} /></>);
		expect(screen.getByText("level")).toBeTruthy();
		expect(screen.queryByText("notification")).toBeNull();
		await act(() => jest.advanceTimersByTime(TOAST_MS));
		expect(screen.queryByText("level")).toBeNull();
		expect(screen.getByText("notification")).toBeTruthy();
		await act(() => jest.advanceTimersByTime(TOAST_MS - 1));
		expect(screen.getByText("notification")).toBeTruthy();
		await act(() => jest.advanceTimersByTime(1));
		expect(screen.queryByText("notification")).toBeNull();
	});
	it("brings the next one as soon as the first is sent away", async () => {
		await render(<><Teller messages={["level"]} /><Teller messages={["notification"]} /></>);
		await fireEvent.press(screen.getByRole("alert"));
		expect(screen.getByText("notification")).toBeTruthy();
	});
	it("gives a second message of the same teller a turn and a countdown of its own", async () => {
		await render(<><Teller messages={["same", "same"]} /><Teller messages={["other"]} /></>);
		await act(() => jest.advanceTimersByTime(TOAST_MS));
		expect(screen.getByText("other")).toBeTruthy();
		expect(screen.queryByText("same")).toBeNull();
		await act(() => jest.advanceTimersByTime(TOAST_MS));
		expect(screen.getByText("same")).toBeTruthy();
		await act(() => jest.advanceTimersByTime(TOAST_MS));
		expect(screen.queryByRole("alert")).toBeNull();
	});
	it("leaves the line when it is no longer wanted", async () => {
		const view = await render(<><Teller key="first" messages={["level"]} /><Teller key="second" messages={["notification"]} /></>);
		await view.rerender(<Teller key="second" messages={["notification"]} />);
		expect(screen.getByText("notification")).toBeTruthy();
	});
});
