import {
	render, screen
} from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { spokenText } from "@/src/design/SpokenText";
import { TwemojiText } from "@/src/design/TwemojiText";
import {
	heldBack, spokenStruck, struckParts
} from "@/src/display/Struck";

const LINE = `Rare · ${heldBack("1\u202f212", "35")} et 4`;

describe("figures held back by the player's level", () => {
	it("cuts a line around its struck-out figures, and leaves the others whole", () => {
		expect(struckParts(LINE)).toEqual([
			{
				text: "Rare · ", struck: false
			},
			{
				text: "1\u202f212", struck: true
			},
			{
				text: " 35 et 4", struck: false
			}
		]);
		expect(struckParts("Rare")).toEqual([
			{
				text: "Rare", struck: false
			}
		]);
	});

	it("tells a screen reader both figures in words, and never the marks", () => {
		const spoken = "Rare · 1\u202f212, limité à 35 par votre niveau et 4";
		expect(spokenStruck(LINE)).toBe(spoken);
		expect(spokenText(LINE)).toBe(spoken);
	});

	it("draws the full figure struck out, without the marks", async () => {
		await render(<TwemojiText>{LINE}</TwemojiText>);
		expect(StyleSheet.flatten(screen.getByText("1\u202f212").props.style).textDecorationLine).toBe("line-through");
		expect(screen.queryByText(/~/u)).toBeNull();
		expect(screen.getByLabelText(/limité à 35 par votre niveau/u)).toBeTruthy();
	});
});
