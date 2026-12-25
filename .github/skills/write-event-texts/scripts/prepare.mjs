/**
 * Build the workshop input of a big event: <work>/input/<id>.json.
 *
 * Usage:
 *   node prepare.mjs <event id> [--draft-ref <git ref>] [--model <name>] [--bible <path>] [--work <dir>]
 *   node prepare.mjs <new event id> --new-on-map <map id> [--model <name>] [--bible <path>] [--work <dir>]
 *
 * original = the version of origin/develop, draft = the version at --draft-ref (a contributor's draft to rework), if given.
 * A new event (--new-on-map) has no original: it triggers on the given map, and every possibility of the output is new.
 * An event triggered by map attributes (mapAttributes) gets every map carrying them: their names, descriptions, neighbours
 * and canon blocks when they are few, or no place at all when the event can trigger almost anywhere (continent1).
 * The canon block of the place comes from Annex A of the lore bible: --bible, or the file of the Crownicles/Tools repository.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import {
	entriesOf, listJsonFiles, ordered, parseJson, readJson, REPO_ROOT, setKey, stringifyJson, workDirectory, writeFile
} from "./common.mjs";

const BIBLE_URL = "https://raw.githubusercontent.com/Crownicles/Tools/master/documents/crownicles-lore-proposition.md";

/**
 * Read a JSON file of the repository at a git ref
 * @param {string} ref
 * @param {string} path
 * @returns {any}
 */
function gitJson(ref, path) {
	return parseJson(execFileSync("git", ["-C", REPO_ROOT, "show", `${ref}:${path}`], { encoding: "utf8", maxBuffer: 1 << 30 }));
}

/**
 * Value of a key that must exist (Python's dict[key])
 * @param {object} object
 * @param {string} key
 * @returns {any}
 */
function need(object, key) {
	if (!Object.hasOwn(object, key)) {
		throw new Error(`KeyError: '${key}'`);
	}
	return object[key];
}

/**
 * Text of the lore bible, or null with a warning when it cannot be read
 * @param {string | undefined} path
 * @returns {Promise<string | null>}
 */
async function readBible(path) {
	try {
		if (path) {
			return readFileSync(path, "utf8");
		}
		const response = await fetch(BIBLE_URL);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}`);
		}
		return await response.text();
	}
	catch (error) {
		console.warn(`warning: cannot read the lore bible (${path ?? BIBLE_URL}: ${error.message}), canonBlock left empty`);
		return null;
	}
}

/**
 * Canon block of a place in Annex A of the lore bible ("#### <name> · `<id>`" up to the next heading)
 * @param {string | null} bible
 * @param {string} name
 * @param {number} mapId
 * @returns {string}
 */
function canonBlock(bible, name, mapId) {
	const match = bible?.match(new RegExp(`#### ${RegExp.escape(name)} · \`${mapId}\`.*?(?=\\n#### |\\n## |<!-- canon:end)`, "s"));
	return match ? match[0] : "";
}

// Above this number of maps, an event triggered by map attributes happens "anywhere": no place, no neighbour
const MAX_LISTED_PLACES = 6;

function linksToEvent(event, eventId) {
	return Object.values(event.possibilities ?? {})
		.flatMap(possibility => Object.values(possibility.outcomes ?? {}))
		.filter(outcome => String(outcome.nextEvent) === String(eventId) && outcome.mapLink !== undefined)
		.map(outcome => outcome.mapLink);
}

/**
 * The maps an event without triggers is reached on: the end of the mapLink of every outcome that chains to it with nextEvent
 * @param {string} eventId
 * @returns {number[]}
 */
function nextEventMapIds(eventId) {
	const mapIds = new Set();
	for (const file of listJsonFiles(join(REPO_ROOT, "Core/resources/events"))) {
		for (const link of linksToEvent(readJson(file), eventId)) {
			mapIds.add(readJson(join(REPO_ROOT, `Core/resources/mapLinks/${link}.json`)).endMap);
		}
	}
	return [...mapIds].sort((a, b) => a - b);
}

/**
 * The maps where an event triggers: the map of its mapId trigger, every map carrying an attribute of its mapAttributes triggers,
 * or, for an event without triggers, the map where the event that chains to it (nextEvent) sends the player
 * @param {object[]} triggers
 * @param {string} eventId
 * @returns {number[]}
 */
function triggerMapIds(triggers, eventId) {
	const withMap = triggers.find(t => Object.hasOwn(t, "mapId"));
	if (withMap) {
		return [withMap.mapId];
	}
	const attributes = new Set(triggers.flatMap(t => t.mapAttributes ?? []));
	if (attributes.size === 0) {
		const chained = nextEventMapIds(eventId);
		if (chained.length > 0) {
			return chained;
		}
		throw new Error(`event ${eventId} has no trigger with a mapId or mapAttributes, and no event chains to it`);
	}
	return listJsonFiles(join(REPO_ROOT, "Core/resources/mapLocations"))
		.filter(file => attributes.has(readJson(file).attribute))
		.map(file => Number(basename(file, ".json")))
		.sort((a, b) => a - b);
}

/**
 * The neighbours of a map, closest first
 * @param {number} mapId
 * @param {object} locations
 * @returns {object[]}
 */
function neighboursOf(mapId, locations) {
	const neighbours = [];
	for (const file of listJsonFiles(join(REPO_ROOT, "Core/resources/mapLinks"))) {
		const link = readJson(file);
		if (link.startMap === mapId) {
			const end = link.endMap;
			neighbours.push(ordered([
				["mapId", end],
				["name", need(locations, String(end)).name],
				["minutes", link.tripDuration],
				["type", readJson(join(REPO_ROOT, `Core/resources/mapLocations/${end}.json`)).type]
			]));
		}
	}
	return neighbours.sort((a, b) => a.minutes - b.minutes);
}

/**
 * The place fields of the input for the maps where the event triggers
 * @param {number[]} mapIds
 * @param {object} locations
 * @param {string | null} bible
 * @returns {[string, any][]}
 */
function placeFields(mapIds, locations, bible) {
	if (mapIds.length > MAX_LISTED_PLACES) {
		return [
			["mapId", null],
			["place", `n'importe quel lieu (${mapIds.length} lieux possibles) : l'intro ne nomme pas de lieu`],
			["placeType", "any"],
			["placeDescription", ""],
			["neighbours", []],
			["isCity", false],
			["city", null],
			["canonBlock", ""]
		];
	}
	const cities = listJsonFiles(join(REPO_ROOT, "Core/resources/cities")).map(file => readJson(file));
	const places = mapIds.map(mapId => ({
		mapId,
		location: need(locations, String(mapId)),
		type: readJson(join(REPO_ROOT, `Core/resources/mapLocations/${mapId}.json`)).type,
		city: cities.find(c => (c.maps ?? []).includes(mapId)) ?? null
	}));
	const byPlace = places.map(p => neighboursOf(p.mapId, locations));

	// A destination type must exist next to every place the event can trigger on, or the outcome finds no link
	const commonTypes = byPlace.map(list => new Set(list.map(n => n.type))).reduce((a, b) => new Set([...a].filter(type => b.has(type))));
	const neighbours = [...new Map(byPlace.flat().filter(n => commonTypes.has(n.type)).map(n => [n.mapId, n])).values()]
		.sort((a, b) => a.minutes - b.minutes);
	return [
		["mapId", mapIds.length === 1 ? mapIds[0] : null],
		...mapIds.length === 1
			? []
			: [["mapIds", mapIds], ["neighboursByPlace", Object.fromEntries(places.map((p, i) => [p.location.name, byPlace[i]]))]],
		["place", places.map(p => p.location.name).join(" / ")],
		["placeType", [...new Set(places.map(p => p.type))].join(" / ")],
		["placeDescription", places.map(p => p.location.description).join("\n")],
		["neighbours", neighbours],
		["isCity", places.every(p => p.city !== null)],
		["city", places.length === 1 ? places[0].city : null],
		["canonBlock", places.map(p => canonBlock(bible, p.location.name, p.mapId)).filter(Boolean).join("\n\n")]
	];
}

/**
 * @param {string[]} argv
 * @returns {Promise<number>} exit code
 */
async function main(argv) {
	const { values: options, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			"draft-ref": { type: "string" },
			"model": { type: "string", default: "" },
			"bible": { type: "string" },
			"work": { type: "string" },
			"new-on-map": { type: "string" }
		}
	});
	const newOnMap = options["new-on-map"];
	const draftRef = options["draft-ref"];
	const conflictingSources = newOnMap && draftRef;
	if (positionals.length !== 1 || conflictingSources) {
		console.error("Usage: node prepare.mjs <event id> [--draft-ref <git ref>] [--model <name>] [--bible <path>] [--work <dir>]");
		console.error("       node prepare.mjs <new event id> --new-on-map <map id> [--model <name>] [--bible <path>] [--work <dir>]");
		return 2;
	}
	const [eventId] = positionals;

	const { devData, devLang } = newOnMap
		? { devData: { triggers: [{ mapId: Number(newOnMap) }], possibilities: {} }, devLang: { text: "", possibilities: {} } }
		: {
			devData: gitJson("origin/develop", `Core/resources/events/${eventId}.json`),
			devLang: need(gitJson("origin/develop", "Lang/fr/events.json"), eventId)
		};
	const locations = readJson(join(REPO_ROOT, "Lang/fr/models.json")).map_locations;
	const fields = placeFields(triggerMapIds(devData.triggers, eventId), locations, await readBible(options.bible));

	const out = ordered([
		["eventId", eventId],
		["model", options.model],
		...fields,
		["triggers", devData.triggers],
		["original", devLang],
		["outcomeData", ordered(entriesOf(devData.possibilities).map(([name, possibility]) => [name, possibility.outcomes]))]
	]);
	if (draftRef) {
		setKey(out, "draft", ordered([
			["author", spawnSync("git", ["-C", REPO_ROOT, "log", "-1", "--format=%an", draftRef], { encoding: "utf8" }).stdout.trim()],
			["lang", need(gitJson(draftRef, "Lang/fr/events.json"), eventId)],
			["data", gitJson(draftRef, `Core/resources/events/${eventId}.json`)]
		]));
	}
	writeFile(join(workDirectory(options.work), "input", `${eventId}.json`), stringifyJson(out, 1));
	const bool = value => (value ? "True" : "False");
	console.log(`input/${eventId}.json: ${out.place} (${out.placeType}), ${out.neighbours.length} neighbours, city=${bool(out.isCity)}, draft=${bool(draftRef)}`);
	return 0;
}

process.exitCode = await main(process.argv.slice(2));
