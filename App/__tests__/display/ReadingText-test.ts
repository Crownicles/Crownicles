import {
	readdirSync, readFileSync
} from "fs";
import { join } from "path";
import { readingText } from "@/src/display/ReadingText";

const LANG_FOLDER = join(__dirname, "../../../Lang");

function eventTexts(language: string): string[] {
	const events: Record<string, { text?: unknown }> = JSON.parse(readFileSync(join(LANG_FOLDER, language, "events.json"), "utf8"));
	return Object.values(events).map(event => event.text)
		.filter((text): text is string => typeof text === "string");
}

const sentence = (letter: string): string => `${letter}${"a".repeat(98)}.`;

describe("a story laid out to be read", () => {
	it("takes a bold opening as the title, with the emoji that follows it", () => {
		expect(readingText("**Bienvenue !** 👑 Vous partez.")).toEqual({
			title: "Bienvenue ! 👑", paragraphs: ["Vous partez."]
		});
	});

	it("keeps a bold name that only starts a sentence inside the sentence", () => {
		expect(readingText("**Rex** vous suit.")).toEqual({ paragraphs: ["**Rex** vous suit."] });
	});

	it("starts a paragraph at the end of a sentence, once there is enough to read", () => {
		const story = [
			"A",
			"B",
			"C",
			"D"
		].map(sentence).join(" ");
		expect(readingText(story).paragraphs).toEqual([`${sentence("A")} ${sentence("B")}`, `${sentence("C")} ${sentence("D")}`]);
	});

	it("never cuts what someone is saying, nor leaves a few words alone at the end", () => {
		const speech = `« ${sentence("A")} ${sentence("B")} ${sentence("C")} »`;
		expect(readingText(speech).paragraphs).toEqual([speech]);
		expect(readingText(`${sentence("A")} ${sentence("B")} Fin.`).paragraphs).toHaveLength(1);
	});

	it.each(readdirSync(LANG_FOLDER).filter(name => (/^[a-z]{2}$/u).test(name)))("loses not a word of the events written in %s", language => {
		const texts = eventTexts(language);
		expect(texts.length).toBeGreaterThan(0);
		for (const text of texts) {
			const {
				title, paragraphs
			} = readingText(text);
			const words = (value: string): string => value.replaceAll("**", "").replace(/\s+/gu, " ")
				.trim();
			expect(words([title ?? "", ...paragraphs].join(" "))).toBe(words(text));
		}
	});
});
