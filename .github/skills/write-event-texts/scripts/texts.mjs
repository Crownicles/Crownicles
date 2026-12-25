/**
 * Style checks of the texts of a rewritten event
 */
import {
	entriesOf, keysOf
} from "./common.mjs";
import {
	byCodePoint, difference, get, need, pyRepr, truthy
} from "./python.mjs";
import { checkText } from "./text-rules.mjs";

/** @typedef {import("./text-rules.mjs").Report} Report */

function checkPossibilityTexts(report, name, possibility, original) {
	if (name !== "end") {
		checkText(report, `${name}.text`, get(possibility, "text"), {
			ref: get(original, "text", ""), kind: "choice"
		});
	}
	else if (truthy(get(possibility, "text"))) {
		report.errors.push("end.text: the end possibility has no choice label");
	}
	for (const [outcome, text] of entriesOf(get(possibility, "outcomes", {}))) {
		checkText(report, `${name}.outcomes.${outcome}`, text, { ref: get(get(original, "outcomes", {}), outcome, "") });
	}
	for (const [outcome, texts] of entriesOf(get(possibility, "fights", {}))) {
		for (const [side, text] of entriesOf(texts)) {
			checkText(report, `${name}.fights.${outcome}.${side}`, text);
		}
	}
	for (const [outcome, text] of entriesOf(get(possibility, "timeGains", {}))) {
		checkText(report, `${name}.timeGains.${outcome}`, text);
	}
}

/**
 * Check the texts: intro, choice labels and outcomes, against the original ones
 * @param {Report} report
 * @param {any} out writer output
 * @param {any} orig original event
 */
export function checkTexts(report, out, orig) {
	const origPossibilities = need(orig, "possibilities");
	checkText(report, "text", get(out, "text"), {
		ref: need(orig, "text"), kind: "intro"
	});
	for (const [variant, text] of entriesOf(get(out, "introVariants", {}))) {
		checkText(report, `introVariants.${variant}`, text, {
			ref: need(orig, "text"), kind: "intro"
		});
	}
	const tp = get(out, "possibilities", {});
	const missing = difference(keysOf(origPossibilities), keysOf(tp));
	if (missing.size > 0) {
		report.errors.push(`original possibilities removed: ${pyRepr([...missing].sort(byCodePoint))}`);
	}
	// A new event has no original: all its possibilities are new
	if (keysOf(origPossibilities).length > 0 && difference(keysOf(tp), keysOf(origPossibilities)).size > 2) {
		report.warnings.push("more than 2 new possibilities");
	}
	for (const [name, possibility] of entriesOf(tp)) {
		checkPossibilityTexts(report, name, possibility, get(origPossibilities, name, {}));
	}
}
