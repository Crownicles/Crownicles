import {
	render, screen
} from "@testing-library/react-native";
import { changeLanguage } from "i18next";
import {
	ReplyCountdown, replyTimeLeft, spokenReplyTimeLeft
} from "@/src/collectors/ReplyCountdown";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import frenchApp from "../../../Lang/fr/app.json";

describe("time left to answer", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
		applyServerBundle({
			language: "fr", namespaces: { app: frenchApp }, icons: {}, rules: fakeGameRules
		});
	});

	it.each([
		[4_260, "Encore 1\u00A0h\u00A010"],
		[4_201, "Encore 1\u00A0h\u00A010"],
		[4_200, "Encore 1\u00A0h\u00A009"],
		[3_601, "Encore 1\u00A0h"],
		[359, "Encore 5\u00A0min"],
		[300, "Encore 4\u00A0min"],
		[61, "Encore 1\u00A0min"],
		[60, "Encore 59 s"],
		[46, "Encore 45 s"],
		[1, "Encore 0 s"]
	])("never announces more than what is left (%i s under way)", (secondsLeft, text) => {
		expect(replyTimeLeft(secondsLeft)).toBe(text);
	});

	it("says the last minute aloud in steps of ten seconds", () => {
		const spoken = Array.from({ length: 60 }, (_unused, second) => spokenReplyTimeLeft(second + 1));
		expect(new Set(spoken)).toEqual(new Set([
			"Encore 0 s",
			"Encore 10 s",
			"Encore 20 s",
			"Encore 30 s",
			"Encore 40 s",
			"Encore 50 s"
		]));
		expect(spokenReplyTimeLeft(359)).toBe("Encore 5\u00A0min");
	});

	it("shows what is left, then that it is over, or that the answer is on its way", async () => {
		const view = await render(<ReplyCountdown secondsLeft={46} />);
		expect(screen.getByText("Encore 45 s")).toBeTruthy();
		expect(screen.getByLabelText("Encore 40 s")).toBeTruthy();
		await view.rerender(<ReplyCountdown secondsLeft={0} />);
		expect(screen.getByText(frenchApp.collector.expired)).toBeTruthy();
		await view.rerender(<ReplyCountdown secondsLeft={46} pending />);
		expect(screen.getByText(frenchApp.collector.answering)).toBeTruthy();
	});
});
