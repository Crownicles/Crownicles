/**
 * Balance of the events for the typical player profiles of the production (references/balance-data.json).
 *
 *   node .github/skills/write-event-texts/scripts/balance.mjs            report of every event, map and profile
 *   node .github/skills/write-event-texts/scripts/balance.mjs <id>...    detail of some events, profile by profile
 *
 * For each profile, each choice keeps the outcomes the profile can get (same rules as OutcomeRequirements.ts),
 * each outcome gets a score (health, time, money, items…), and the share of costly outcomes is compared to bounds.
 * The method, the score and the bounds are explained in references/balance.md.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	REPO_ROOT, listJsonFiles, readJson, writeFile
} from "./common.mjs";
import { globalChecks } from "./balance-checks.mjs";
import { percent } from "./balance-format.mjs";
import { eventDetail, fullReport } from "./balance-report.mjs";
import { zoneBalance } from "./balance-zones.mjs";

export { globalChecks, zoneBalance };
export { BOUNDS } from "./balance-checks.mjs";
export { EVENT_HINTS, eventHints } from "./balance-hints.mjs";
export { isOutcomeValidForProfile } from "./balance-requirements.mjs";
export { COSTLY, REWARDING, SCORE, eventBalance, outcomeScore, winChance } from "./balance-scoring.mjs";
export { contributions } from "./balance-zones.mjs";

const SKILL = join(REPO_ROOT, ".github", "skills", "write-event-texts");

/**
 * Durations of the effects, read from Lib/src/types/Effect.ts
 */
function effectDurations() {
	const source = readFileSync(join(REPO_ROOT, "Lib", "src", "types", "Effect.ts"), "utf8");
	return Object.fromEntries([...source.matchAll(/new Effect\("(\w+)", "[^"]*", (\d+)[,)]/gu)].map(([, id, minutes]) => [id, Number(minutes)]));
}

/**
 * Everything the analysis reads from the game data
 */
export function loadBalanceContext() {
	const materials = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "materials"))
		.map(path => [Number(path.match(/(\d+)\.json$/u)[1]), readJson(path)]));
	const events = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "events"))
		.map(path => [path.match(/(\d+)\.json$/u)[1], readJson(path)]));
	const maps = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "mapLocations"))
		.map(path => [Number(path.match(/(\d+)\.json$/u)[1]), readJson(path)]));
	const lang = JSON.parse(readFileSync(join(REPO_ROOT, "Lang", "fr", "models.json"), "utf8"));
	return {
		data: JSON.parse(readFileSync(join(SKILL, "references", "balance-data.json"), "utf8")),
		reviewed: new Set(Object.keys(JSON.parse(readFileSync(join(SKILL, "reviewed.json"), "utf8")))),
		effects: effectDurations(),
		materials,
		events,
		maps,
		mapNames: Object.fromEntries(Object.entries(lang.map_locations).map(([id, map]) => [id, map.name]))
	};
}

/**
 * How a new version of an event moves the global figures and bounds
 * @returns {string[]}
 */
export function globalImpact(eventId, event, context) {
	const before = zoneBalance(context);
	const after = zoneBalance({
		...context, events: {
			...context.events, [eventId]: event
		}
	});
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	const shift = (a, b) => `${percent(a)}${Math.round(a * 100) === Math.round(b * 100) ? "" : ` -> ${percent(b)}`}`;
	const figures = (label, was, is) => `${label} pays ${shift(was.costly, is.costly)}, gains ${shift(was.rewarding, is.rewarding)}`;
	const lines = [[
		figures("population", before.population, after.population),
		...[real[0], real[real.length - 1]].map(profile => figures(profile.id, before.profiles[profile.id], after.profiles[profile.id]))
	].join("; ")];
	const crossed = result => new Map(globalChecks(result, context).filter(item => !item.ok).map(item => [item.bound, item.detail]));
	const [was, is] = [crossed(before), crossed(after)];
	// A map bound moves with the profile's mean over the game: only the maps of the event are detailed
	const mapOf = bound => (/^(black|golden|white|barren) /u.test(bound) ? after.zones.find(zone => zone.mapId === Number(bound.split(" ")[1])) : null);
	const isOwn = bound => !mapOf(bound) || mapOf(bound).events.includes(eventId);
	return [...lines, ...boundChanges(was, is, isOwn)];
}

function boundChanges(was, is, isOwn) {
	const lines = [];
	const removedBounds = [...was.keys()].filter(bound => !is.has(bound));
	let others = -removedBounds.filter(bound => !isOwn(bound)).length;
	for (const [bound, detail] of is) {
		if (!isOwn(bound)) {
			others += was.has(bound) ? 0 : 1;
		}
		else if (!was.has(bound)) {
			lines.push(`crosses: ${detail}`);
		}
		else if (was.get(bound) !== detail) {
			lines.push(`still crosses: ${detail}`);
		}
	}
	for (const bound of removedBounds.filter(isOwn)) {
		lines.push(`no longer crosses: ${was.get(bound)}`);
	}
	if (others !== 0) {
		lines.push(otherMapChanges(others));
	}
	return lines;
}

function otherMapChanges(others) {
	return `${others > 0 ? "+" : ""}${others} map bound${Math.abs(others) > 1 ? "s" : ""} elsewhere, because the profiles' means over the game move`;
}

function main() {
	const context = loadBalanceContext();
	const ids = process.argv.slice(2).filter(arg => /^\d+$/u.test(arg));
	if (ids.length > 0) {
		console.log(ids.map(id => eventDetail(id, context)).join("\n"));
		return;
	}
	const { text, zoneResult, checks } = fullReport(context);
	const output = join(REPO_ROOT, ".event-rewrites", "balance", "report.md");
	writeFile(output, `${text}\n`);
	console.log(`Population: ${percent(zoneResult.population.costly)} of the outcomes cost the player, ${percent(zoneResult.population.rewarding)} reward him.`);
	for (const profile of context.data.profiles) {
		const result = zoneResult.profiles[profile.id];
		console.log(`  ${profile.id.padEnd(22)} costly ${percent(result.costly).padStart(5)}  rewarding ${percent(result.rewarding).padStart(5)}  mean ${result.mean.toFixed(1)}`);
	}
	const crossed = checks.filter(item => !item.ok);
	console.log(crossed.length === 0 ? "Every global bound is respected." : ["Global bounds crossed:", ...crossed.map(item => `  ${item.detail}`)].join("\n"));
	console.log(`Report: ${output}`);
}

if (process.argv[1]?.endsWith("balance.mjs")) {
	main();
}
