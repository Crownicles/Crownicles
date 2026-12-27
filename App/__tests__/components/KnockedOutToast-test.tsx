import { ReactElement } from "react";
import {
	render, screen
} from "@testing-library/react-native";
import { KnockedOutToast } from "@/src/components/KnockedOutToast";

jest.mock("@/src/AppIcons", () => ({ AppIcons: { getIcon: (): string => "💀" } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));
jest.mock("@/src/design/Sections", () => {
	const { Text } = jest.requireActual("react-native");
	return { Toast: ({ subtitle }: { subtitle: string }): ReactElement => <Text>{subtitle}</Text> };
});

describe("why a tab is closed to a knocked-out player", () => {
	it("is said on a press, not for the presses of an earlier fall", async () => {
		const view = await render(<KnockedOutToast asked={3} />);
		expect(screen.queryByText("app:death.locked")).toBeNull();
		await view.rerender(<KnockedOutToast asked={4} />);
		expect(screen.getByText("app:death.locked")).toBeTruthy();
	});
});
