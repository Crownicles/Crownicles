import { Text } from "react-native";
import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { SideRail } from "@/src/components/SideRail";
import { CapsuleTab } from "@/src/components/CapsuleTabBar";
import {
	Compass, PawPrint
} from "@/src/design/FightIcons";

const TABS: CapsuleTab[] = [
	{
		name: "index", title: "Aventure", Icon: Compass, isNew: false
	},
	{
		name: "pet", title: "Familier", Icon: PawPrint, isNew: true
	}
];

function rail(props: Partial<React.ComponentProps<typeof SideRail>> = {}): React.JSX.Element {
	return <SideRail tabs={TABS} focused="index" held={false} identity={<Text>Joueur</Text>} onSelect={jest.fn()} onSettings={jest.fn()} {...props} />;
}

describe("SideRail", () => {
	it("names every tab, marks the one shown and dots the new one", async () => {
		await render(rail());

		expect(screen.getByRole("tab", { name: "Aventure" })).toBeSelected();
		expect(screen.getByRole("tab", { name: "Familier" })).not.toBeSelected();
		expect(screen.getByTestId("rail-new-mark")).toBeOnTheScreen();
	});

	it("opens the tab pressed", async () => {
		const onSelect = jest.fn();
		await render(rail({ onSelect }));

		await fireEvent.press(screen.getByRole("tab", { name: "Familier" }));
		expect(onSelect).toHaveBeenCalledWith("pet");
	});

	it("locks the other tabs while an event waits for an answer", async () => {
		const onSelect = jest.fn();
		await render(rail({
			held: true, onSelect
		}));

		await fireEvent.press(screen.getByRole("tab", { name: "Familier" }));
		expect(onSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("tab", { name: "Familier" })).toBeDisabled();
	});
});
