import { ReactNode } from "react";
import {
	Dimensions, StyleSheet, Text
} from "react-native";
import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	EntryRow, ExpandableEntry, Fact, LockHint, Standing, SwitchRow
} from "@/src/design/Sections";
import { UnitIcon } from "@/src/components/UnitIcon";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

function Price(): ReactNode {
	return null;
}

describe("a row for a screen reader", () => {
	it("reads what stands for a row end drawn by a component of its own, such as a price (#5303)", async () => {
		const Price = (): null => null;
		await render(<ExpandableEntry label="Potion" caption="fact" end={<Price />} endSpoken="90 money" expanded={false} onToggle={jest.fn()} />);
		expect(screen.getByRole("button", { name: "Potion" })).toHaveProp("accessibilityValue", { text: "fact, 90 money" });
	});
	it("says its price, its unit and why it is refused after its name", async () => {
		await render(<ExpandableEntry
			label="Repas"
			caption={<LockHint inRow lock={{ reason: "Il vous manque 30" }} />}
			end={<><Text>90</Text><UnitIcon unit="money" size={12} /><Price /></>}
			expanded={false}
			onToggle={jest.fn()}
		/>);
		expect(screen.getByRole("button", { name: "Repas" })).toHaveProp("accessibilityValue", { text: "Il vous manque 30, 90, app:profile.fields.money" });
	});

	it("is no button when nothing answers it, and a disabled one when it is switched off", async () => {
		await render(<><EntryRow title="Statement" subtitle="fact" /><EntryRow title="Closed" disabled onPress={jest.fn()} /></>);
		expect(screen.queryByRole("button", { name: "Statement" })).toBeNull();
		expect(screen.getByLabelText("Statement")).toHaveProp("accessibilityValue", { text: "fact" });
		expect(screen.getByRole("button", { name: "Closed" })).toBeDisabled();
	});

	it("tells whether a setting is on, once, and toggles from there", async () => {
		const onChange = jest.fn();
		await render(<SwitchRow label="Vibrations" value onChange={onChange} />);
		const row = screen.getByRole("switch", { name: "Vibrations" });
		expect(row).toBeChecked();
		await fireEvent.press(row);
		expect(onChange).toHaveBeenCalledWith(false);
	});

	it("reads a fact in one go, with its unit", async () => {
		await render(<Fact label="Prix" value="90" unit="money" />);
		expect(screen.getByLabelText("Prix")).toHaveProp("accessibilityValue", { text: "90, app:profile.fields.money" });
	});
});

describe("a heading", () => {
	it("is declared as one, and keeps a lone word whole", async () => {
		await render(<Standing caption="Profil" title="Noctambule" />);
		const title = screen.getByRole("header");
		expect(title).toHaveTextContent("Noctambule");
		expect(title).toHaveProp("adjustsFontSizeToFit", true);
	});

	it("goes under its emblem in very large text", async () => {
		await act(async () => Dimensions.set({ window: {
			...Dimensions.get("window"), fontScale: 2
		} }));
		await render(<Standing testID="standing" emblem={<Text>emblem</Text>} caption="Profil" title="Noctambule" />);
		const identity = screen.getByTestId("standing").children[0];
		expect(typeof identity === "string" ? null : StyleSheet.flatten(identity.props.style).flexDirection).toBe("column");
	});
});
