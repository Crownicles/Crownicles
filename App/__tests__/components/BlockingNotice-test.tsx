import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { BlockingNotice } from "@/src/components/BlockingNotice";
import { openAppUpdate } from "@/src/navigation/AppUpdate";

jest.mock("@/src/navigation/AppUpdate", () => ({ openAppUpdate: jest.fn(() => Promise.resolve()) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: { getIconOrNull: (): string => "" } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

describe("BlockingNotice", () => {
	it("leads an outdated app to its update, and stays on screen", async () => {
		const onRetry = jest.fn();
		await render(<BlockingNotice state={AuthStateEnum.APP_OUTDATED} onRetry={onRetry} onLeave={jest.fn()} />);
		await fireEvent.press(screen.getByText("app:boot.update"));
		expect(openAppUpdate).toHaveBeenCalledTimes(1);
		expect(onRetry).not.toHaveBeenCalled();
		expect(screen.getByText("app:boot.appOutdated")).toBeTruthy();
		expect(screen.queryByText("app:common.reconnect")).toBeNull();
	});

	it.each([AuthStateEnum.SERVER_OUTDATED, AuthStateEnum.CONNECTION_ERROR])("offers to try again, not to update, in state %s", async state => {
		await render(<BlockingNotice state={state} onRetry={jest.fn()} onLeave={jest.fn()} />);
		expect(screen.getByText("app:common.reconnect")).toBeTruthy();
		expect(screen.queryByText("app:boot.update")).toBeNull();
	});
});
