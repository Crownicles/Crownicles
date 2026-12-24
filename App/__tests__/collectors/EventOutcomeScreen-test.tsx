import {
	render, screen
} from "@testing-library/react-native";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import { EFFECT_TONES } from "@/src/design/Sections";

jest.mock("@/src/store/usePlayerProfile", () => ({ usePlayerProfile: (): object => ({ status: "loading" }) }));

async function showOutcome(label: string): Promise<void> {
	await render(<EventOutcomeScreen
		story="Belle trouvaille."
		effects={[
			{
				label, value: "+3", tone: EFFECT_TONES.GAIN
			}
		]}
		continueLabel="Continuer"
		onContinue={jest.fn()}
	/>);
}

describe("the end of an event", () => {
	it("tells the story before what it brought, then the way on", async () => {
		await showOutcome("Bois");
		const page = JSON.stringify(screen.toJSON());
		const places = [
			"Belle trouvaille.",
			"+3",
			"Continuer"
		].map(text => page.lastIndexOf(text));
		expect(places).not.toContain(-1);
		expect(places).toEqual([...places].sort((first, second) => first - second));
	});

	it("draws the emoji an item carries in its name as the icon of its row", async () => {
		await showOutcome("🪶 Aluminium léger");
		expect(screen.getByLabelText("🪶")).toBeTruthy();
		expect(screen.getByText("Aluminium léger")).toBeTruthy();
	});
});
