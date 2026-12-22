import {describe, expect, it} from "vitest";
import * as path from "node:path";
import * as fs from "node:fs";
import {LANG_DIR} from "./langDirectory";

describe("Translation control characters", () => {
	const locales = fs.readdirSync(LANG_DIR).filter(entry => fs.statSync(path.join(LANG_DIR, entry)).isDirectory());

	it.each(locales)("%s should not contain any invisible control character", locale => {
		const files = fs.readdirSync(path.join(LANG_DIR, locale)).filter(file => file.endsWith(".json"));
		const filesWithControlCharacters = files.filter(file => {
			const content = JSON.stringify(JSON.parse(fs.readFileSync(path.join(LANG_DIR, locale, file), "utf-8")));

			// JSON.stringify escapes them as \\u0001, line breaks and tabs have their own escape
			return /\\u00[01][0-9a-f]/u.test(content);
		});
		expect(filesWithControlCharacters).toEqual([]);
	});
});
