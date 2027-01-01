import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { PetMood } from "@/src/components/PetMood";
import * as LargeText from "@/src/design/useLargeText";

const FACES = [
	"😼",
	"😾",
	"🙀",
	"😺",
	"😻"
];
const mockFace = (path: string): string => FACES[Number(path.split(".")[1])];
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (path: string): string => mockFace(path), getIconOrNull: (path: string): string => mockFace(path)
} }));

function pet(loveLevel: number): OwnedPet {
	return {
		typeId: 3, rarity: 1, sex: "f", loveLevel, nickname: "Aster"
	} as OwnedPet;
}

describe("mood of the pet", () => {
	afterEach(() => jest.restoreAllMocks());

	it("shows the five faces of Discord, and the word of the current one alone", async () => {
		await render(<PetMood pet={pet(4)} />);
		expect(screen.getAllByLabelText(/^(😼|😾|🙀|😺|😻)$/u)).toHaveLength(5);
		expect(screen.getByText("Apprivoisée")).toBeTruthy();
		expect(screen.queryByText("Dressée")).toBeNull();
	});

	it("is read as one sentence, with the rung it stands on", async () => {
		await render(<PetMood pet={pet(4)} />);
		const row = screen.getByRole("button", { name: "Mentalité" });
		expect(row.props.accessibilityValue.text).toBe("Apprivoisée, niveau 4 sur 5");
	});

	it("explains what moves it when it is touched", async () => {
		await render(<PetMood pet={pet(1)} />);
		expect(screen.queryByTestId("pet-mood-sheet")).toBeNull();
		await fireEvent.press(screen.getByTestId("pet-mood"));
		expect(screen.getByText("Mentalité · Aster")).toBeTruthy();
		expect(screen.getByText(/Elle baisse un peu au fil des jours/u)).toBeTruthy();
	});

	it("keeps the five faces together in a very large text, the word under them", async () => {
		jest.spyOn(LargeText, "useLargeText").mockReturnValue(true);
		await render(<PetMood pet={pet(3)} />);
		expect(screen.getAllByLabelText(/^(😼|😾|🙀|😺|😻)$/u)).toHaveLength(6);
		expect(screen.getByText("Craintive")).toBeTruthy();
	});
});
