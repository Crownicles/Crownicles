import { entriesOf } from "./common.mjs";
import { get, getOrEmpty, need, pyStr, truthy } from "./python.mjs";
import { eventOutcomes, isPositiveInteger, outcomeText } from "./validate-fields.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

/**
 * Maps where a recurring character never appears, as decided by the canBeExecuted of his small event (Core/src/core/smallEvents)
 */
const CHARACTER_EXCLUDED_MAPS = [
	{
		name: "Moltiar", mapIds: [15], reason: "badPet keeps him away from Mont Célestrum, where Talvar lives"
	}
];

function checkCityStay(report, path, x, inp) {
	const changesCityStay = truthy(get(x, "forceStayInCity")) || truthy(get(x, "forceLeaveCity"));
	if (changesCityStay && !truthy(need(inp, "isCity"))) {
		report.errors.push(`${path}: forceStayInCity/forceLeaveCity outside a city`);
	}
}

function checkNeighbours(report, path, destinations, neighbourTypes) {
	if (truthy(destinations) && !Array.from(destinations).some(type => neighbourTypes.has(type))) {
		report.errors.push(`${path}: no neighbour of type ${pyStr(destinations)}`);
	}
}

/**
 * Check where an outcome sends the player: city stay only in a city, destination among the neighbours
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{inp: any, neighbourTypes: Set<string>}} context
 */
export function checkOutcomeTravel(report, path, x, context) {
	checkCityStay(report, path, x, context.inp);
	const destinations = get(x, "mapTypesDestination");
	checkNeighbours(report, path, destinations, context.neighbourTypes);
	checkLostPlayer(report, path, x);
	// Only a destination drawn among map types can leave the previous map out: a forced link or a U-turn goes where it says
	if (Object.hasOwn(x, "avoidPreviousMap") && !canAvoidPreviousMap(x, destinations)) {
		report.errors.push(`${path}: avoidPreviousMap must be true and go with mapTypesDestination, without goBackToPreviousMap or mapLink`);
	}
}

// Fields choosing where the player goes next
const FORCED_DESTINATION_KEYS = ["mapLink", "goBackToPreviousMap", "mapTypesDestination", "mapTypesExcludeDestination"];

/**
 * The next destination of a lost player is drawn at random right after the outcome, unless the outcome forces one
 */
function checkLostPlayer(report, path, x) {
	const fight = getOrEmpty(x, "fight");
	const isLost = [x, getOrEmpty(fight, "won"), getOrEmpty(fight, "lost")].some(result => get(result, "effect") === "lost");
	const forced = FORCED_DESTINATION_KEYS.filter(key => truthy(get(x, key)));
	if (isLost && forced.length > 0) {
		report.errors.push(`${path}: a lost player goes to a random destination, remove ${forced.join(", ")}`);
	}
}

function canAvoidPreviousMap(x, destinations) {
	const fixedDestination = get(x, "goBackToPreviousMap") === true || Object.hasOwn(x, "mapLink");
	return x.avoidPreviousMap === true && truthy(destinations) && !fixedDestination;
}

// A time gain leaves the player part of the trip to walk: at most this share of the shortest trip it can start
const TIME_GAIN_MAX_TRIP_SHARE = 0.5;
// Keys that keep the trip from starting right after the outcome, while the time gain is told at its first report
const KEYS_DELAYING_THE_TRIP = ["fight", "forceStayInCity", "effect", "lostTime"];

/**
 * Check the time an outcome gains on the trip it starts: a forced destination, a trip that starts right away, at most
 * half of it, and the text of the small event that tells it (possibility.timeGains.<outcome>)
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{text: any, places: Record<string, {type: string, minutes: number}[]>}} context
 */
export function checkOutcomeTimeGain(report, path, x, { text, places }) {
	const timeGain = get(x, "timeGain");
	if (timeGain === null) {
		if (text !== null) {
			report.errors.push(`${path}: a timeGains text, but the outcome gains no time`);
		}
		return;
	}
	checkTimeGainTrip(report, path, x, places);
	if (typeof text !== "string") {
		report.errors.push(`${path}: a time gain needs the text timeGains.<outcome>, told by a small event at the first report of the trip`);
	}
}

function checkTripStart(report, path, x) {
	if (!truthy(get(x, "mapTypesDestination")) && !Object.hasOwn(x, "mapLink")) {
		report.errors.push(`${path}: a time gain needs a forced destination (mapTypesDestination or mapLink), so that the trip starts right after the outcome`);
	}
	const delaying = KEYS_DELAYING_THE_TRIP.filter(key => Object.hasOwn(x, key));
	if (delaying.length > 0) {
		report.errors.push(`${path}: a time gain goes without ${delaying.join(", ")}: the trip must start right after the outcome`);
	}
}

function checkTimeGainTrip(report, path, x, places) {
	if (!isPositiveInteger(x.timeGain)) {
		report.errors.push(`${path}: timeGain must be a positive number of minutes`);
	}
	checkTripStart(report, path, x);
	const types = get(x, "mapTypesDestination", []);
	const trips = Object.values(places).flat().filter(neighbour => types.includes(neighbour.type)).map(neighbour => neighbour.minutes);
	const shortest = Math.min(...trips);
	if (trips.length > 0 && x.timeGain > shortest * TIME_GAIN_MAX_TRIP_SHARE) {
		report.errors.push(`${path}: timeGain ${x.timeGain} min, more than half of the shortest trip it can start (${shortest} min): the player walks part of the way`);
	}
}

// Words saying the player is already at a place, not on the way to it
const ARRIVAL = "(?:vous arrivez|arrivée?|vous voilà|vous atteignez|vous débouchez|jusqu'au bas de|jusqu'au cœur de)";
// The edge, the foot or the gates of a place are still outside it
const OUTSIDE = /\b(?:lisière|pied|portes?|sortie|abords|entrée)\b/iu;

function startsTrip(x) {
	if (truthy(get(x, "mapTypesDestination"))) {
		return true;
	}
	return get(x, "goBackToPreviousMap") === true || truthy(get(x, "mapLink"));
}

function arrivalPatterns(inp) {
	return Array.from(get(inp, "neighbours", []))
		.map(neighbour => String(get(neighbour, "name", ""))).filter(Boolean)
		.map(place => new RegExp(`${ARRIVAL}((?:\\s+\\S+){0,4}?)\\s+${place.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`, "iu"));
}

function describesArrival(text, patterns) {
	return patterns.some(pattern => {
		const match = pattern.exec(text);
		return match !== null && !OUTSIDE.test(match[1]);
	});
}

/**
 * Outcomes that send the player to a neighbour (mapTypesDestination, goBackToPreviousMap, mapLink)
 * but already say he is there: the game plays the trip after the outcome
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 * @param {any} inp
 */
export function checkArrivalNarration(report, dp, tp, inp) {
	const patterns = arrivalPatterns(inp);
	const found = eventOutcomes(dp)
		.filter(entry => startsTrip(entry.x) && describesArrival(String(outcomeText(tp, entry)), patterns))
		.map(({ name, outcome }) => `${name}.${outcome}`);
	if (found.length > 0) {
		report.warnings.push(`${found.length} outcomes send the player to a neighbour but say he is already there: the game plays the trip after the outcome, tell the departure (vous continuez vers…, vous prenez la piste de…): ${found.join(", ")}`);
	}
}

function characterTexts(out) {
	const texts = [get(out, "text", ""), ...entriesOf(get(out, "introVariants", {})).map(([, text]) => text)];
	for (const [, possibility] of entriesOf(get(out, "possibilities", {}))) {
		texts.push(...entriesOf(get(possibility, "outcomes", {})).map(([, text]) => text));
		for (const [, sides] of entriesOf(get(possibility, "fights", {}))) {
			texts.push(...entriesOf(sides).map(([, text]) => text));
		}
		texts.push(...entriesOf(get(possibility, "timeGains", {})).map(([, text]) => text));
	}
	return texts;
}

/**
 * Check that no recurring character appears on a map his small event keeps him away from
 * @param {Report} report
 * @param {any} out writer output
 */
export function checkCharacterPlaces(report, out) {
	const mapIds = new Set(get(getOrEmpty(out, "data"), "triggers", []).map(trigger => get(trigger, "mapId")));
	const texts = characterTexts(out);
	for (const character of CHARACTER_EXCLUDED_MAPS) {
		if (character.mapIds.some(mapId => mapIds.has(mapId)) && texts.some(text => String(text).includes(character.name))) {
			report.errors.push(`${character.name} appears on map ${character.mapIds.join(", ")}: ${character.reason}`);
		}
	}
}
