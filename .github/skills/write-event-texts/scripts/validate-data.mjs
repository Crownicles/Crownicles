import { entriesOf, isObject, keysOf } from "./common.mjs";
import { byCodePoint, difference, get, getOrEmpty, need, pyEqual, pyInt, pyRepr, pyStr } from "./python.mjs";
import { checkCoverage, checkMonotony } from "./coverage.mjs";
import { checkOutcome, checkOutcomeFight, isConditional } from "./validate-outcomes.mjs";
import { checkOutcomeTimeGain, checkArrivalNarration } from "./validate-travel.mjs";
import { checkTierVariety, checkOrdinaryFoes, checkAmplitude } from "./validate-difficulty.mjs";
import { checkKarmaOfPeople, checkSameSpeciesPets, checkScentFinds } from "./validate-narration.mjs";
import { checkIntroVariants } from "./validate-variants.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

/**
 * Whether two sets hold the same elements
 * @param {Set<unknown>} a
 * @param {Set<unknown>} b
 * @returns {boolean}
 */
function haveSameElements(a, b) {
	return a.size === b.size && [...a].every(item => b.has(item));
}

/**
 * Whether a possibility has too few outcomes ("end" may have any)
 * @param {string} name
 * @param {number} count
 * @returns {boolean}
 */
function isOutcomeCountOff(name, count) {
	return name !== "end" && count < 3;
}

// Rare outcomes (pet, badge, class…) are not capped, but the general case stays readable
const MAX_UNCONDITIONAL_OUTCOMES = 6;

/**
 * Check the outcome ids of a possibility: same as the texts, numbered 0..n-1, and their count
 * @param {Report} report
 * @param {string} name
 * @param {string[]} outcomeIds
 * @param {object} textOutcomes
 */
function checkOutcomeIds(report, name, outcomeIds, textOutcomes) {
	if (!haveSameElements(new Set(outcomeIds), new Set(keysOf(textOutcomes)))) {
		report.errors.push(`${name}: text/data outcome ids differ`);
	}
	const sortedIds = outcomeIds.map(id => [pyInt(id), id]).sort((a, b) => a[0] - b[0])
		.map(([, id]) => id);
	if (sortedIds.some((id, i) => id !== String(i))) {
		report.warnings.push(`${name}: outcome ids are not 0..n-1`);
	}
	if (isOutcomeCountOff(name, outcomeIds.length)) {
		report.warnings.push(`${name}: ${outcomeIds.length} outcomes (at least 3)`);
	}
}

/**
 * Check that the texts and the data have the same possibilities
 * @param {Report} report
 * @param {Set<string>} dataNames
 * @param {Set<string>} textNames
 */
function checkSameNames(report, dataNames, textNames) {
	if (haveSameElements(dataNames, textNames)) {
		return;
	}
	const differing = [...difference(dataNames, textNames), ...difference(textNames, dataNames)];
	report.errors.push(`text/data possibilities differ: ${pyRepr(differing.sort(byCodePoint))}`);
}

/**
 * Neighbours of each place the event happens on: the places of an event triggered on several maps, or its single place
 * @param {any} inp workshop input
 * @returns {Record<string, {mapId: number, name: string, type: string}[]>}
 */
function placesOf(inp) {
	const byPlace = get(inp, "neighboursByPlace", null);
	return isObject(byPlace) ? byPlace : { [String(get(inp, "place", ""))]: get(inp, "neighbours", []) };
}

/**
 * Check the triggers: unchanged from the input, or from the draft when there is one
 * @param {Report} report
 * @param {any} inp workshop input
 * @param {object} data
 */
function checkTriggers(report, inp, data) {
	const draftData = get(getOrEmpty(inp, "draft"), "data", {});
	const inputTriggers = need(inp, "triggers");
	const expectedTriggers = isObject(draftData) && Object.hasOwn(draftData, "triggers") ? draftData.triggers : inputTriggers;
	const triggers = get(data, "triggers");
	// The place is where the event happens: it never moves. The date, the level and the frequency change on the owner's request only
	const places = list => (Array.isArray(list) ? list : []).map(trigger => [get(trigger, "mapId", null), get(trigger, "mapAttributes", null)]);
	if (!pyEqual(places(triggers), places(expectedTriggers))) {
		report.errors.push("data.triggers must keep the places of the input (mapId, mapAttributes; or of the draft when there is one): an event does not move");
	}
	else if (!pyEqual(triggers, expectedTriggers)) {
		report.warnings.push("data.triggers change the date, the level or the frequency of the input: only on the owner's request");
	}
}

/**
 * Check the condition of a possibility: a minimum level, or room for a new pet
 * @param {Report} report
 * @param {string} name possibility
 * @param {object} condition
 */
function checkPossibilityCondition(report, name, condition) {
	for (const key of keysOf(condition).filter(conditionKey => !["level", "canAcceptPet"].includes(conditionKey))) {
		report.errors.push(`${name}.condition: unknown key ${pyStr(key)} (level, canAcceptPet)`);
	}
	if (!Object.hasOwn(condition, "level")) {
		return;
	}
	if (!Number.isInteger(condition.level) || condition.level <= 0) {
		report.errors.push(`${name}.condition.level must be a positive integer`);
	}
}

/**
 * Check the mechanics of the event: triggers, possibilities, outcomes and coverage of the player profiles
 * @param {Report} report
 * @param {any} inp workshop input
 * @param {any} out writer output
 * @param {{pets: Map<number, {rarity: number}>, materials: Map<string, unknown>}} game
 * @returns {{total: number, conditional: number}}
 */
export function checkData(report, inp, out, game) {
	const data = getOrEmpty(out, "data");
	checkTriggers(report, inp, data);
	const tp = get(out, "possibilities", {});
	const dp = get(data, "possibilities", {});
	checkSameNames(report, new Set(keysOf(dp)), new Set(keysOf(tp)));
	const context = {
		inp, neighbourTypes: new Set(need(inp, "neighbours").map(neighbour => need(neighbour, "type"))), ...game
	};
	const places = placesOf(inp);
	const counts = { total: 0, conditional: 0 };
	const leftVariants = new Set(entriesOf(dp).flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).map(([, x]) => get(x, "introVariant")))
		.filter(variant => typeof variant === "string"));
	for (const [name, possibility] of entriesOf(dp)) {
		const outs = get(possibility, "outcomes", {});
		const texts = get(tp, name, {});
		checkOutcomeIds(report, name, keysOf(outs), get(texts, "outcomes", {}));
		const condition = getOrEmpty(possibility, "condition");
		const outcomeContext = { ...context, acceptsPet: get(condition, "canAcceptPet", false) === true };
		for (const [outcome, x] of entriesOf(outs)) {
			counts.total++;
			const path = `data.${name}.${outcome}`;
			counts.conditional += checkOutcome(report, path, x, outcomeContext) ? 1 : 0;
			checkOutcomeFight(report, path, x, { texts: get(get(texts, "fights", {}), outcome), monsters: game.monsters });
			checkOutcomeTimeGain(report, path, x, { text: get(get(texts, "timeGains", {}), outcome), places });
		}
		checkPossibilityCoverage(report, name, entriesOf(outs), { pets: game.pets, places, condition, leftVariants });
	}
	checkTierVariety(report, dp);
	checkAmplitude(report, dp);
	checkKarmaOfPeople(report, dp, tp);
	checkOrdinaryFoes(report, dp, tp);
	checkSameSpeciesPets(report, dp, tp, game.pets);
	checkScentFinds(report, dp, tp);
	checkArrivalNarration(report, dp, tp, inp);
	checkIntroVariants(report, out, dp);
	const fightingChoices = entriesOf(dp).filter(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).some(([, x]) => get(x, "fight") !== null));
	if (fightingChoices.length > 1) {
		report.warnings.push(`${fightingChoices.length} choices lead to a fight (at most 1 per event)`);
	}
	return counts;
}

function checkPossibilityCoverage(report, name, entries, { pets, places, condition, leftVariants }) {
	const outcomes = entries.map(([, x]) => x);
	const unconditional = outcomes.filter(x => !isConditional(x)).length;
	if (unconditional > MAX_UNCONDITIONAL_OUTCOMES) {
		report.warnings.push(`${name}: ${unconditional} outcomes without condition (at most ${MAX_UNCONDITIONAL_OUTCOMES})`);
	}
	checkPossibilityCondition(report, name, condition);
	const coverageError = checkCoverage(name, outcomes, pets, { places, condition, leftVariants: [...leftVariants] });
	if (coverageError) {
		report.errors.push(coverageError);
	}
	// The player picks every possibility but end, where the free character makes the scene vary on its own
	const monotony = name === "end" ? null : checkMonotony(name, entries, pets, condition);
	if (monotony) {
		report.warnings.push(monotony);
	}
}
