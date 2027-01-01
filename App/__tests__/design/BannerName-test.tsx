import {
	render, screen
} from "@testing-library/react-native";
import { ActionBanner } from "@/src/design/Sections";

jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

describe("the name of a banner for a screen reader", () => {
	it("is given whether the banner is busy or done, or Android would keep saying it is busy", async () => {
		const view = await render(<ActionBanner label="Se connecter" pending onPress={jest.fn()} />);
		expect(screen.getByRole("button").props.accessibilityLabel).toBe("Se connecter");
		await view.rerender(<ActionBanner label="Se connecter" onPress={jest.fn()} />);
		expect(screen.getByRole("button").props.accessibilityLabel).toBe("Se connecter");
	});
});
