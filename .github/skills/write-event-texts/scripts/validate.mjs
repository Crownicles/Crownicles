/**
 * Validate a rewritten event: <work>/out/<id>.json against <work>/input/<id>.json.
 *
 * Usage:
 *   node validate.mjs <event id> [--work <dir>]
 *
 * Prints "<n> outcomes, <m> conditional", then the errors and the warnings. Exits with 1 when there is an error.
 * Pets (id, rarity) and materials (id) come from Core/resources of the repository.
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { readJson, REPO_ROOT, workDirectory } from "./common.mjs";
import { get, getOrEmpty, need, truthy } from "./python.mjs";
import { checkTexts } from "./texts.mjs";
import { checkConsistency } from "./consistency.mjs";
import { eventHints, globalImpact, loadBalanceContext } from "./balance.mjs";
import { introVariantKeys } from "./validate-fields.mjs";
import { checkCharacterPlaces } from "./validate-travel.mjs";
import { checkDraftIdeas, checkEndIcons, checkOutcomeCounts, checkPossibilityIcons } from "./validate-rewrite.mjs";
import { checkData } from "./validate-data.mjs";

const RESOURCES = join(REPO_ROOT, "Core/resources");

function jsonFiles(directory) {
	return readdirSync(directory).filter(file => file.endsWith(".json")).map(file => join(directory, file));
}

function loadResources(folder, toEntry) {
	return new Map(jsonFiles(join(RESOURCES, folder)).map(file => toEntry(basename(file, ".json"), readJson(file))));
}

/**
 * Badges an event outcome may depend on, read from EVENT_OUTCOME_BADGES in Lib/src/types/Badge.ts
 * @returns {Set<string>}
 */
function loadEventBadges() {
	const source = readFileSync(join(REPO_ROOT, "Lib/src/types/Badge.ts"), "utf8");
	const values = new Map([...source.matchAll(/(\w+) = "(\w+)"/gu)].map(([, key, value]) => [key, value]));
	const list = source.match(/EVENT_OUTCOME_BADGES = \[([^\]]*)\]/u)?.[1] ?? "";
	return new Set([...list.matchAll(/Badge\.(\w+)/gu)].map(([, key]) => values.get(key)));
}

/**
 * Traces each event leaves (the intro variants of its outcomes), read in Core/resources/events, then in the work directory
 * for the events being rewritten
 * @param {string} work work directory
 * @returns {Map<number, Set<string>>}
 */
function loadEventTraces(work) {
	const variants = data => introVariantKeys(get(data, "possibilities", {}));
	const traces = loadResources("events", (id, data) => [Number(id), variants(data)]);
	for (const file of jsonFiles(join(work, "out"))) {
		const data = getOrEmpty(readJson(file), "data");
		traces.set(Number(basename(file, ".json")), variants(data));
	}
	return traces;
}

function loadGame(work) {
	const names = readJson(join(REPO_ROOT, "Lang/fr/models.json"));
	return {
		pets: loadResources("pets", (key, { rarity, tags }) => {
			const id = Number(key);
			return [id, { name: names.pets[`${id}_male`], rarity, tags: tags ?? [] }];
		}),
		materials: loadResources("materials", (id, { type, rarity }) => [id, { name: names.materials[id], type, rarity }]),
		eventTraces: loadEventTraces(work),
		weaponTags: new Set(jsonFiles(join(RESOURCES, "weapons")).flatMap(file => readJson(file).tags ?? [])),
		eventBadges: loadEventBadges(),
		monsters: new Set(jsonFiles(join(RESOURCES, "monsters")).map(file => basename(file, ".json")))
	};
}

/**
 * Run the checks of an event
 * @param {any} inp workshop input
 * @param {any} out writer output
 * @param {ReturnType<typeof loadGame>} game
 * @returns {{errors: string[], warnings: string[], total: number, conditional: number}}
 */
function validate(inp, out, game) {
	const orig = need(inp, "original");
	const origPossibilities = need(orig, "possibilities");
	const report = { errors: [], warnings: [] };
	checkTexts(report, out, orig);
	const counts = checkData(report, inp, out, game);
	checkConsistency(report, out, game.pets);
	checkDraftIdeas(report, inp, out, game.pets);
	checkCharacterPlaces(report, out);
	checkOutcomeCounts(report, counts, origPossibilities);
	const icons = getOrEmpty(out, "icons");
	const tp = get(out, "possibilities", {});
	checkPossibilityIcons(report, icons, tp, origPossibilities);
	checkEndIcons(report, icons, tp, origPossibilities);
	if (!truthy(get(out, "notes"))) {
		report.warnings.push("notes: missing");
	}
	return { ...report, ...counts };
}

/**
 * How the rewritten event moves the global balance of the game, and the hints it crosses (scripts/balance.mjs)
 * @param {string} eventId
 * @param {object} data the event as it will be written in Core/resources/events
 * @returns {string[]}
 */
function balanceLines(eventId, data) {
	if (!data?.possibilities) {
		return ["no data to measure"];
	}
	const context = loadBalanceContext();
	return [
		...globalImpact(eventId, data, context),
		...eventHints(eventId, data, context).map(hint => `hint: ${hint}`)
	];
}

/**
 * @param {string[]} argv
 * @returns {number} exit code
 */
function main(argv) {
	const { values: options, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: { work: { type: "string" } }
	});
	if (positionals.length !== 1) {
		console.error("Usage: node validate.mjs <event id> [--work <dir>]");
		return 2;
	}
	const [eventId] = positionals;
	const work = workDirectory(options.work);
	const inp = readJson(join(work, "input", `${eventId}.json`));
	const out = readJson(join(work, "out", `${eventId}.json`));
	const {
		errors, warnings, total, conditional
	} = validate(inp, out, loadGame(work));
	console.log(`${total} outcomes, ${conditional} conditional`);
	console.log([errors.length > 0 ? "ERRORS:" : "OK, no error", ...errors].join("\n  "));
	console.log([warnings.length > 0 ? "WARNINGS:" : "no warning", ...warnings].join("\n  "));
	console.log(["BALANCE (information: an event may stand out, the global bounds decide):", ...balanceLines(eventId, get(out, "data"))].join("\n  "));
	return errors.length > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
