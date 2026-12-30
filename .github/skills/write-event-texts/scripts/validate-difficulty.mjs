import { entriesOf } from "./common.mjs";
import { get, getOrEmpty } from "./python.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

const STANDARD_TIER_BOUNDS = {
	attack: [230, 231, 599, 600],
	defense: [180, 181, 519, 520],
	speed: [40, 41, 349, 350]
};

/**
 * Warn when every stat check of the event uses the standard tiers: the difficulty must change from an event to another
 * @param {Report} report
 * @param {any} dp data possibilities
 */
export function checkTierVariety(report, dp) {
	const bounds = entriesOf(dp).flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})))
		.flatMap(([, x]) => Object.keys(STANDARD_TIER_BOUNDS).flatMap(stat => {
			const range = get(getOrEmpty(x, "requirements"), stat);
			return range === null ? [] : [get(range, "min"), get(range, "max")].filter(bound => bound !== null).map(bound => [stat, bound]);
		}));
	if (bounds.length >= 2 && bounds.every(([stat, bound]) => STANDARD_TIER_BOUNDS[stat].includes(bound))) {
		report.warnings.push("every stat check uses the standard tiers: pick the difficulty of each check (easy, standard, hard, very hard) so that it changes from an event to another");
	}
}

/**
 * An ordinary opponent: a correct player overpowers him, the best tenth is not needed
 */
const ORDINARY_FOE = /(?<!\p{L})(?:pilleu(?:r|se)s?|voleu(?:r|se)s?|tire-laine|chapardeu(?:r|se)s?|ivrognes?|vauriens?|détrousseu(?:r|se)s?|pickpockets?)(?!\p{L})/iu;
// The "difficile" tier: success from 700 attack, failure up to 440
const HARD_ATTACK_SUCCESS = 700;
const HARD_ATTACK_FAILURE = 440;

/**
 * Outcomes that ask a hard attack to deal with an ordinary opponent (a pillager, a thief)
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 */
export function checkOrdinaryFoes(report, dp, tp) {
	const found = entriesOf(dp).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.filter(([outcome, x]) => {
			const attack = get(getOrEmpty(x, "requirements"), "attack", null);
			const hard = attack !== null && ((attack.min ?? 0) >= HARD_ATTACK_SUCCESS || (attack.min === undefined && (attack.max ?? 0) >= HARD_ATTACK_FAILURE));
			return hard && ORDINARY_FOE.test(String(get(get(get(tp, name, {}), "outcomes", {}), outcome, "")));
		})
		.map(([outcome]) => `${name}.${outcome}`));
	if (found.length > 0) {
		report.warnings.push(`${found.length} outcomes ask a hard attack to deal with an ordinary opponent (pillager, thief): a correct player overpowers him, cut at 280 / 520 for example (event 25): ${found.join(", ")}`);
	}
}

// The worst scene of an event hurts for real, and its rarest condition pays big (SKILL.md, « Ose les extrêmes »)
const SEVERE_LOSS = -30;
const BIG_MONEY = 400;
const RARE_ITEM = 5;
const BIG_EXPERIENCE = 500;
const BIG_HEAL = 50;

/**
 * Warn of an event whose outcomes all stay mild: no real wound, no big reward
 * @param {Report} report
 * @param {object} dp data possibilities
 */
export function checkAmplitude(report, dp) {
	const outcomes = entriesOf(dp).flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).map(([, x]) => x));
	const results = outcomes.flatMap(x => [x, get(get(x, "fight", {}), "won", {}), get(get(x, "fight", {}), "lost", {})]);
	const losses = results.map(x => get(x, "health", 0)).filter(health => health < 0);
	const worst = Math.min(0, ...losses);
	const mildLoss = losses.length > 0 && worst > SEVERE_LOSS;
	if (mildLoss && !results.some(x => get(x, "effect") === "injured")) {
		report.warnings.push(`the worst outcome costs ${worst} health: let the scene that hurts most hurt for real (-40 to -80, injured), on its weakest tier or its exhausted player`);
	}
	const bigReward = results.some(x => get(x, "money", 0) >= BIG_MONEY
		|| (get(get(get(x, "randomItem", {}), "rarity", {}), "min", 0) ?? 0) >= RARE_ITEM
		|| get(x, "gems", 0) > 0
		|| get(x, "bonusExperience", 0) >= BIG_EXPERIENCE
		|| get(x, "health", 0) >= BIG_HEAL);
	if (!bigReward) {
		report.warnings.push(`no outcome pays big: let the rarest condition be generous (${BIG_MONEY}+ coins, an item of rarity ${RARE_ITEM}+, gems, ${BIG_EXPERIENCE}+ experience, ${BIG_HEAL}+ health)`);
	}
}
