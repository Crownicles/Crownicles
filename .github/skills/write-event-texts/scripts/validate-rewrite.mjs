import { entriesOf, keysOf } from "./common.mjs";
import { difference, get, getOrEmpty, need, truthy } from "./python.mjs";
import { eventOutcomes } from "./validate-variants.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

// Requirements that carry a contributor's idea: a pet, a class or a badge an outcome of the draft was written for
const DRAFT_IDEA_KEYS = ["validPetTypeIds", "petTags", "validClassIds", "badges"];

/**
 * The values of the idea-carrying requirements of a possibilities object, as "key value" strings
 * @param {object} possibilities
 * @returns {Set<string>}
 */
function ideaValues(possibilities) {
	const values = new Set();
	for (const { req } of eventOutcomes(possibilities)) {
		for (const key of DRAFT_IDEA_KEYS) {
			get(req, key, []).forEach(value => values.add(`${key} ${value}`));
		}
	}
	return values;
}

/**
 * When the input carries a contributor's draft, the pets, classes and badges it wrote outcomes for should still have one.
 * A pet listed by id in the draft is kept when an outcome now targets one of its tags (petTags)
 * @param {Report} report
 * @param {any} inp workshop input
 * @param {any} out writer output
 * @param {Map<number, {tags?: string[]}>} pets
 */
export function checkDraftIdeas(report, inp, out, pets) {
	const draft = get(inp, "draft");
	if (!draft) {
		return;
	}
	const kept = ideaValues(get(get(out, "data", {}), "possibilities", {}));
	const keptTags = new Set([...kept].filter(value => value.startsWith("petTags ")).map(value => value.slice("petTags ".length)));
	const isKept = value => kept.has(value)
		|| (value.startsWith("validPetTypeIds ") && (pets.get(Number(value.slice("validPetTypeIds ".length)))?.tags ?? []).some(tag => keptTags.has(tag)));
	const lost = [...ideaValues(get(get(draft, "data", {}), "possibilities", {}))].filter(value => !isKept(value));
	if (lost.length > 0) {
		report.warnings.push(`the draft of ${get(draft, "author", "the contributor")} wrote outcomes for ${lost.join(", ")}, which no outcome uses anymore: keep the contributor's ideas, or say in the notes why each one goes`);
	}
}

/**
 * Check the amount of outcomes: enough conditional ones, more than the original event
 * @param {Report} report
 * @param {{total: number, conditional: number}} counts
 * @param {object} origPossibilities
 */
export function checkOutcomeCounts(report, { total, conditional }, origPossibilities) {
	if (total && conditional / total < 0.4) {
		report.warnings.push(`only ${conditional}/${total} outcomes are conditional (rewritten events: about 3/4)`);
	}
	const originalTotal = entriesOf(origPossibilities).reduce((sum, [, possibility]) => sum + keysOf(need(possibility, "outcomes")).length, 0);
	if (total <= originalTotal) {
		report.warnings.push(`${total} outcomes, not more than the original`);
	}
}

/**
 * Check that every new possibility has an emoji
 * @param {Report} report
 * @param {object} icons
 * @param {object} tp possibilities of the texts
 * @param {object} origPossibilities
 */
export function checkPossibilityIcons(report, icons, tp, origPossibilities) {
	const newPossibilities = difference(difference(keysOf(tp), keysOf(origPossibilities)), ["end"]);
	for (const name of [...newPossibilities].filter(possibility => !truthy(get(icons, possibility)))) {
		report.errors.push(`icons: missing emoji for new possibility ${name}`);
	}
}

/**
 * Check that every new outcome of the "end" possibility has an emoji
 * @param {Report} report
 * @param {object} icons
 * @param {object} tp possibilities of the texts
 * @param {object} origPossibilities
 */
export function checkEndIcons(report, icons, tp, origPossibilities) {
	const newEnd = difference(keysOf(get(get(tp, "end", {}), "outcomes", {})), keysOf(get(get(origPossibilities, "end", {}), "outcomes", {})));
	const endIcons = getOrEmpty(icons, "end");
	for (const outcome of [...newEnd].filter(endOutcome => !truthy(get(endIcons, endOutcome)))) {
		report.errors.push(`icons: missing emoji for new end outcome ${outcome}`);
	}
}
