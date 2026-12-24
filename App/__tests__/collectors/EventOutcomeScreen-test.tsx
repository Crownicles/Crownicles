import {
	act, fireEvent, render, screen
} from "@testing-library/react-native";
import {
	GAME_NOTICES, GameNoticeRes, RECEIVED_PET_PLACES
} from "ws-packets/src/fromServer/common/GameNoticeRes";
import { ItemRarity } from "ws-packets/src/objects/ItemRarity";
import { Sounds } from "@/src/audio/Sounds";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { gameNoticeStore } from "@/src/store/GameNoticeStore";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import { EFFECT_TONES } from "@/src/design/Sections";

jest.mock("@/src/store/usePlayerProfile", () => ({ usePlayerProfile: (): object => ({ status: "loading" }) }));

async function showOutcome(label: string, value = "+3"): Promise<void> {
	await render(<EventOutcomeScreen
		story="Belle trouvaille."
		effects={[
			{
				label, value, tone: EFFECT_TONES.GAIN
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

	it("gives the row to a gain told in words, and keeps what it is under it", async () => {
		await showOutcome("Recette découverte", "🍬 Bonbon artisanal (Niv. 1)");
		expect(screen.getByLabelText("🍬")).toBeTruthy();
		const page = JSON.stringify(screen.toJSON());
		expect(page.indexOf("Bonbon artisanal (Niv. 1)")).toBeLessThan(page.indexOf("Recette découverte"));
	});

	it("names the pet the event brought, then leaves nothing to announce", async () => {
		const play = jest.spyOn(Sounds, "play").mockImplementation(() => undefined);
		await showOutcome("Bois");
		await act(async () => Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(GameNoticeRes.wireName, {
			notice: {
				type: GAME_NOTICES.PET_RECEIVED, petTypeId: 11, petSex: "m", petRarity: ItemRarity.LEGENDARY, place: RECEIVED_PET_PLACES.PLAYER
			}
		}));
		expect(screen.getAllByTestId("event-effect")).toHaveLength(2);
		expect(play).toHaveBeenCalledWith("foundLegendary");
		expect(gameNoticeStore.getSnapshot()).not.toBeNull();
		await fireEvent.press(screen.getByRole("button", { name: /Continuer/ }));
		expect(gameNoticeStore.getSnapshot()).toBeNull();
	});
});
