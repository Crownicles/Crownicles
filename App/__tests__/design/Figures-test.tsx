import {
	render, screen
} from "@testing-library/react-native";
import { Figures } from "@/src/design/Sections";

jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));

describe("headline figures for a screen reader", () => {
	it("says each value right after its caption, with the unit an emoji shows", async () => {
		await render(<Figures items={[
			{
				caption: "Temps restant", value: "1 h"
			},
			{
				caption: "Points récoltés", value: "202", unit: "score"
			}
		]} />);
		expect(screen.getByLabelText("Temps restant").props.accessibilityValue).toEqual({ text: "1 h" });
		expect(screen.getByLabelText("Points récoltés").props.accessibilityValue.text).toMatch(/^202\b.*app:profile\.fields\./u);
	});
	it("does the same for a lone figure", async () => {
		await render(<Figures items={[
			{
				caption: "Prix", value: "10"
			}
		]} />);
		expect(screen.getByLabelText("Prix").props.accessibilityValue).toEqual({ text: "10" });
	});
});
