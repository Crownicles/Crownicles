import { entriesOf, isObject, keysOf } from "./common.mjs";
import { difference, get, getOrEmpty, need, pyStr } from "./python.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

// Words that tie a trace to the previous visit, while it lasts until an outcome removes it
const AGEING_WORDS = /(?<!\p{L})(?:neu(?:f|ve|fs|ves)|fraîche(?:ment)?|tout juste|vient d(?:e|')|la dernière fois|l'autre jour)(?!\p{L})/u;

/**
 * The requirements of an outcome that can close for good: the level and the cooking level only go up, and the class stats grow
 * with the level, so a ceiling on them ends up out of reach; a campaign mission never comes back. The other requirements
 * (money, karma, pet, class, equipment, materials, badges) ask the player for a state they can reach again
 * @param {object} req requirements of the outcome
 * @returns {string[]}
 */
function closingRequirements(req) {
	return [
		...["level", "cookingLevel", "attack", "defense", "speed"].filter(key => get(getOrEmpty(req, key), "max") !== null).map(key => `${key} max ${req[key].max}`),
		...Object.hasOwn(req, "campaignCurrentMissionId") ? [`campaign mission ${req.campaignCurrentMissionId}`] : []
	];
}

export function eventOutcomes(possibilities) {
	return entriesOf(possibilities).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.map(([outcome, x]) => ({ name, outcome, x, req: getOrEmpty(x, "requirements") })));
}

function collectIntroVariants(report, outcomes) {
	const left = new Set();
	for (const { name, outcome, x } of outcomes) {
		if (!Object.hasOwn(x, "introVariant")) {
			continue;
		}
		if (typeof x.introVariant !== "string" || !/^[a-z][A-Za-z0-9]*$/u.test(x.introVariant)) {
			report.errors.push(`data.${name}.${outcome}: introVariant must be a camelCase key`);
			continue;
		}
		left.add(x.introVariant);
	}
	return left;
}

function checkTraceAge(report, out, outcomes) {
	// A trace lasts until an outcome removes it, maybe many visits later: its texts do not tie it to the previous visit
	for (const [variant, text] of entriesOf(get(out, "introVariants", {}))) {
		if (AGEING_WORDS.test(text)) {
			report.warnings.push(`introVariants.${variant}: ${pyStr(text.match(AGEING_WORDS)[0])}: the trace lasts until an outcome removes it, maybe many visits later; describe it so that it stays true`);
		}
	}
	const possibilities = get(out, "possibilities", {});
	for (const { name, outcome, req } of outcomes) {
		if (get(req, "introVariant") === null && get(req, "traces") === null) {
			continue;
		}
		const text = get(get(get(possibilities, name, {}), "outcomes", {}), outcome, "");
		if (AGEING_WORDS.test(text)) {
			report.warnings.push(`${name}.outcomes.${outcome}: ${pyStr(text.match(AGEING_WORDS)[0])}: the trace may come from many visits ago`);
		}
	}
}

function checkVariantKeys(report, left, texts) {
	for (const variant of difference(left, texts)) {
		report.errors.push(`introVariants.${variant}: missing text for the intro variant an outcome leaves`);
	}
	for (const variant of difference(texts, left)) {
		report.errors.push(`introVariants.${variant}: no outcome leaves this intro variant`);
	}
}

function collectVariantRemovers(report, outcomes, left) {
	const removers = new Map();
	for (const { name, outcome, x, req } of outcomes) {
		const path = `${name}.${outcome}`;
		const named = [get(req, "introVariant"), ...get(req, "excludedIntroVariants", [])];
		for (const variant of named.filter(key => key !== null && !left.has(key))) {
			report.errors.push(`data.${path}: names the intro variant ${pyStr(variant)}, which no outcome of the event leaves`);
		}
		if (!Object.hasOwn(x, "removeIntroVariant")) {
			continue;
		}
		if (x.removeIntroVariant !== true || get(req, "introVariant") === null) {
			report.errors.push(`data.${path}: removeIntroVariant must be true, on an outcome that requires the intro variant it removes`);
			continue;
		}
		removers.set(req.introVariant, [...removers.get(req.introVariant) ?? [], { path, closing: closingRequirements(req) }]);
	}
	return removers;
}

/**
 * Check that every intro variant left by an outcome has its text and an outcome that removes it, and that every variant text is left by an outcome
 * @param {Report} report
 * @param {any} out writer output
 * @param {object} dp possibilities of the data
 */
export function checkIntroVariants(report, out, dp) {
	const outcomes = eventOutcomes(dp);
	const left = collectIntroVariants(report, outcomes);
	checkTraceAge(report, out, outcomes);
	checkVariantKeys(report, left, new Set(keysOf(get(out, "introVariants", {}))));
	const removers = collectVariantRemovers(report, outcomes, left);
	for (const variant of left) {
		if (!removers.has(variant)) {
			report.errors.push(`introVariants.${variant}: no outcome removes this trace, it would stay forever: add one that shows how it disappears (removeIntroVariant)`);
		}
		else if (removers.get(variant).every(remover => remover.closing.length > 0)) {
			const closing = removers.get(variant).map(remover => `${remover.path}: ${remover.closing.join(", ")}`).join("; ");
			report.errors.push(`introVariants.${variant}: every outcome that removes this trace can close for good (${closing}), a player past these bounds would keep it forever`);
		}
	}
}

/**
 * Check that the traces of other events the requirements read exist: another event leaves them
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 * @param {{inp: object, eventTraces: Map<number, Set<string>>}} game
 */
export function checkTraceReferences(report, path, req, game) {
	for (const key of ["traces", "excludedTraces"]) {
		for (const trace of get(req, key, [])) {
			checkTrace(report, `${path}: ${key}`, trace, game);
		}
	}
}

function checkTrace(report, path, trace, game) {
	const { eventId, introVariant } = isObject(trace) ? trace : {};
	const validFields = Number.isInteger(eventId) && typeof introVariant === "string";
	if (!validFields || keysOf(trace).length !== 2) {
		report.errors.push(`${path} lists { eventId, introVariant } objects`);
	}
	else if (eventId === Number(need(game.inp, "eventId"))) {
		report.errors.push(`${path} reads the trace of the event itself, use introVariant or excludedIntroVariants`);
	}
	else if (!game.eventTraces.get(eventId)?.has(introVariant)) {
		report.errors.push(`${path}: no outcome of the event ${eventId} leaves the intro variant ${pyStr(introVariant)}`);
	}
}
