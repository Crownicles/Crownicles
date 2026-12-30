import {describe, expect, it} from "vitest";
import * as path from "node:path";
import * as fs from "node:fs";
import {LANG_DIR} from "./langDirectory";

/**
 * Every control character but the tab and the line break
 */
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B-\u001F\u007F]/u;

function hasControlCharacter(translation: unknown): boolean {
	if (typeof translation === "string") {
		return CONTROL_CHARACTERS.test(translation);
	}
	return typeof translation === "object" && translation !== null && Object.values(translation).some(hasControlCharacter);
}

describe("Translation control characters", () => {
	const locales = fs.readdirSync(LANG_DIR).filter(entry => fs.statSync(path.join(LANG_DIR, entry)).isDirectory());

	it.each(locales)("%s should not contain any invisible control character", locale => {
		const files = fs.readdirSync(path.join(LANG_DIR, locale)).filter(file => file.endsWith(".json"));
		expect(files.filter(file => hasControlCharacter(JSON.parse(fs.readFileSync(path.join(LANG_DIR, locale, file), "utf-8"))))).toEqual([]);
	});

	it.each(["\u0001", "\b", "\f", "\r"])("detects %j in a nested translation", character => {
		expect(hasControlCharacter({texts: ["Bonjour", `Bon${character}jour`]})).toBe(true);
	});

	it("accepts line breaks and tabs", () => {
		expect(hasControlCharacter({text: "Bonjour\n\tà tous"})).toBe(false);
	});
});
