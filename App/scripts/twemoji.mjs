/**
 * Ships the drawings of the game's emojis with the app: downloaded when shown, one that failed left an empty disc.
 * Run it after adding an emoji to `Lib/src/CrowniclesIcons.ts`: node scripts/twemoji.mjs
 */
import {
	existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import twemoji from "@twemoji/api";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const FOLDER = join(APP, "assets/twemoji");
const SOURCE = "https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg";
const PARALLEL = 8;
const TRIES = 4;

const icons = readFileSync(join(APP, "../Lib/src/CrowniclesIcons.ts"), "utf8");
const names = new Set();
for (const [, text] of icons.matchAll(/"([^"\n]*\p{Extended_Pictographic}[^"\n]*|[0-9#*]\uFE0F?\u20E3|[\u{1F1E6}-\u{1F1FF}]{2})"/gu)) {
	names.add(twemoji.convert.toCodePoint(text.includes("\u200D") ? text : text.replaceAll("\uFE0F", "")));
}
const wanted = [...names].sort();

mkdirSync(FOLDER, { recursive: true });
for (const file of readdirSync(FOLDER)) {
	if (file.endsWith(".svg") && !names.has(file.slice(0, -4))) {
		rmSync(join(FOLDER, file));
	}
}

const missing = wanted.filter(name => !existsSync(join(FOLDER, `${name}.svg`)));

/** The network may drop one of so many requests: each is tried again before giving up. */
async function drawing(name, triesLeft = TRIES) {
	try {
		const answer = await fetch(`${SOURCE}/${name}.svg`);
		if (!answer.ok) {
			throw new Error(`No drawing for ${name}: ${answer.status}`);
		}
		return await answer.text();
	}
	catch (error) {
		if (triesLeft <= 1) {
			throw error;
		}
		return drawing(name, triesLeft - 1);
	}
}

async function download() {
	for (let name = missing.pop(); name; name = missing.pop()) {
		writeFileSync(join(FOLDER, `${name}.svg`), await drawing(name));
	}
}
await Promise.all(Array.from({ length: PARALLEL }, download));

writeFileSync(join(APP, "src/design/TwemojiAssets.ts"), `/** Written by \`scripts/twemoji.mjs\`: the drawing of each emoji of the game, loaded only once it is shown. */
export const TWEMOJI_ASSETS: Readonly<Record<string, () => number>> = {
${wanted.map(name => `	"${name}": () => require("../../assets/twemoji/${name}.svg")`).join(",\n")}
};
`);
console.log(`${wanted.length} emojis`);
