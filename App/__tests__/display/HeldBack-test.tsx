import {
	render, screen
} from "@testing-library/react-native";
import { AppIcons } from "@/src/AppIcons";
import { spokenText } from "@/src/design/SpokenText";
import { TwemojiText } from "@/src/design/TwemojiText";
import {
	heldBack, spokenHeldBack
} from "@/src/display/HeldBack";

const line = (): string => `Rare · ${heldBack("1\u202f212", "35")} et 4`;

describe("figures held back by the player's level", () => {
	it("says what the figure is worth first, then its full value under a lock", () => {
		expect(line()).toBe("Rare · 35\u00a0(🔒\u00a01\u202f212) et 4");
	});

	it("takes the lock of the server when it sends one, and still tells both figures", () => {
		const icon = jest.spyOn(AppIcons, "getIconOrNull").mockReturnValue("🔐");
		expect(line()).toContain("(🔐\u00a0");
		expect(spokenHeldBack(line())).toBe("Rare · 1\u202f212, limité à 35 par votre niveau et 4");
		icon.mockRestore();
	});

	it("tells a screen reader both figures in words, and never the lock", async () => {
		const spoken = "Rare · 1\u202f212, limité à 35 par votre niveau et 4";
		expect(spokenHeldBack(line())).toBe(spoken);
		expect(spokenText(line())).toBe(spoken);
		await render(<TwemojiText>{line()}</TwemojiText>);
		expect(screen.getByLabelText(spoken)).toBeTruthy();
	});

	it("leaves every other text as it is", () => {
		expect(spokenHeldBack("Rare (2 / 3)")).toBe("Rare (2 / 3)");
		expect(spokenHeldBack("35 (niveau 3)")).toBe("35 (niveau 3)");
	});
});
