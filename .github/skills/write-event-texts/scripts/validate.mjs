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
import { entriesOf, readJson, REPO_ROOT, workDirectory } from "./common.mjs";
import { get, getOrEmpty, need, truthy } from "./python.mjs";
import { checkTexts } from "./texts.mjs";
import { checkConsistency } from "./consistency.mjs";
import { eventHints, globalImpact, loadBalanceContext } from "./balance.mjs";
import { checkCharacterPlaces } from "./validate-travel.mjs";
import { checkDraftIdeas, checkEndIcons, checkOutcomeCounts, checkPossibilityIcons } from "./validate-rewrite.mjs";
import { checkData } from "./validate-data.mjs";

/**
 * Pets of the game: id -> { name, rarity, tags } (pet 0 is "no pet")
 * @returns {Map<number, {name: string, rarity: number, tags: string[]}>}
 */
function loadPets() {
	const names = readJson(join(REPO_ROOT, "Lang/fr/models.json")).pets;
	const directory = join(REPO_ROOT, "Core/resources/pets");
	return new Map(readdirSync(directory).filter(file => file.endsWith(".json"))
		.map(file => {
			const id = Number(basename(file, ".json"));
			const { rarity, tags } = readJson(join(directory, file));
			return [id, { name: names[`${id}_male`], rarity, tags: tags ?? [] }];
		}));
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
 * Tags carried by at least one weapon of the game
 * @returns {Set<string>}
 */
function loadWeaponTags() {
	const directory = join(REPO_ROOT, "Core/resources/weapons");
	return new Set(readdirSync(directory).filter(file => file.endsWith(".json"))
		.flatMap(file => readJson(join(directory, file)).tags ?? []));
}

/**
 * Ids of the monsters of the game
 * @returns {Set<string>}
 */
function loadMonsters() {
	return new Set(readdirSync(join(REPO_ROOT, "Core/resources/monsters")).filter(file => file.endsWith(".json"))
		.map(file => basename(file, ".json")));
}

/**
 * Traces each event leaves (the intro variants of its outcomes), read in Core/resources/events, then in the work directory
 * for the events being rewritten
 * @param {string} work work directory
 * @returns {Map<number, Set<string>>}
 */
function loadEventTraces(work) {
	const traces = new Map();
	for (const directory of [join(REPO_ROOT, "Core/resources/events"), join(work, "out")]) {
		for (const file of readdirSync(directory).filter(name => name.endsWith(".json"))) {
			const json = readJson(join(directory, file));
			const data = directory.endsWith("out") ? getOrEmpty(json, "data") : json;
			traces.set(Number(basename(file, ".json")), new Set(entriesOf(get(data, "possibilities", {}))
				.flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).map(([, x]) => get(x, "introVariant")))
				.filter(variant => typeof variant === "string")));
		}
	}
	return traces;
}

/**
 * Materials of the game: id -> { name, type, rarity }
 * @returns {Map<string, {name: string, type: string, rarity: number}>}
 */
function loadMaterials() {
	const names = readJson(join(REPO_ROOT, "Lang/fr/models.json")).materials;
	const directory = join(REPO_ROOT, "Core/resources/materials");
	return new Map(readdirSync(directory).filter(file => file.endsWith(".json"))
		.map(file => {
			const id = basename(file, ".json");
			const { type, rarity } = readJson(join(directory, file));
			return [id, { name: names[id], type, rarity }];
		}));
}

/**
 * Run the checks of an event
 * @param {any} inp workshop input
 * @param {any} out writer output
 * @param {{pets: Map<number, {rarity: number}>, materials: Map<string, unknown>, eventTraces: Map<number, Set<string>>}} game
 * @returns {{errors: string[], warnings: string[], total: number, conditional: number}}
 */
function validate(inp, out, game) {
	const orig = need(inp, "original");
	const origPossibilities = need(orig, "possibilities");
	const report = { errors: [], warnings: [] };
	checkTexts(report, out, orig);
	const counts = checkData(report, inp, out, {
		...game, weaponTags: loadWeaponTags(), eventBadges: loadEventBadges(), monsters: loadMonsters()
	});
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
	} = validate(inp, out, { pets: loadPets(), materials: loadMaterials(), eventTraces: loadEventTraces(work) });
	console.log(`${total} outcomes, ${conditional} conditional`);
	console.log([errors.length > 0 ? "ERRORS:" : "OK, no error", ...errors].join("\n  "));
	console.log([warnings.length > 0 ? "WARNINGS:" : "no warning", ...warnings].join("\n  "));
	console.log(["BALANCE (information: an event may stand out, the global bounds decide):", ...balanceLines(eventId, get(out, "data"))].join("\n  "));
	return errors.length > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
