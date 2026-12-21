/**
 * Mark big events as reviewed by the owner: their rewrite is considered done.
 *
 * Usage:
 *   node review.mjs <event id ...>            mark the events as reviewed (today)
 *   node review.mjs --remove <event id ...>   remove the mark
 *
 * The marks live in reviewed.json, next to this skill. A mark stays when the event is retouched afterwards: remove it only
 * after a major change.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readJson, REPO_ROOT } from "./common.mjs";

const REVIEWED_PATH = join(REPO_ROOT, ".github/skills/write-event-texts/reviewed.json");

function main(argv) {
	const { values, positionals } = parseArgs({
		args: argv, allowPositionals: true, options: { remove: { type: "boolean" } }
	});
	const reviewed = readJson(REVIEWED_PATH);
	const lang = readJson(join(REPO_ROOT, "Lang/fr/events.json"));
	const today = new Date().toISOString().slice(0, 10);
	for (const id of positionals) {
		if (values.remove) {
			delete reviewed[id];
			continue;
		}
		if (!lang[id]) {
			console.error(`unknown event ${id}`);
			return 1;
		}
		reviewed[id] = { date: today };
	}
	const sorted = Object.fromEntries(Object.keys(reviewed).sort((a, b) => Number(a) - Number(b)).map(id => [id, reviewed[id]]));
	writeFileSync(REVIEWED_PATH, `${JSON.stringify(sorted, null, "\t")}\n`);
	console.log(`reviewed events: ${Object.keys(sorted).join(", ") || "none"}`);
	return 0;
}

process.exitCode = main(process.argv.slice(2));
