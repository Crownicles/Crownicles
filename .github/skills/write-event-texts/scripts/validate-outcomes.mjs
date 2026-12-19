import { keysOf } from "./common.mjs";
import { difference, get, getOrEmpty, pyStr, truthy } from "./python.mjs";
import { checkOutcomeMaterials, checkRequirementShapes, checkRequirementReferences } from "./validate-requirements.mjs";
import { checkOutcomeTravel } from "./validate-travel.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

const OUTCOME_KEYS = new Set([
	"condition", "requirements", "lostTime", "health", "karma", "effect", "money", "energy", "gems", "tokens", "bonusExperience",
	"bonusPoints", "randomItem", "randomPet", "givePet", "oneshot", "nextEvent", "mapTypesDestination", "mapTypesExcludeDestination",
	"mapLink", "goBackToPreviousMap", "avoidPreviousMap", "timeGain", "forceStayInCity", "forceLeaveCity", "tags", "consumeMaterials", "giveMaterials", "fight", "useBed", "petLove",
	"introVariant", "removeIntroVariant"
]);

const EFFECTS = new Set([
	"occupied", "sleeping", "drunk", "freezing", "feetHurt", "hurt", "sick", "jailed", "injured", "starving", "confounded", "scared",
	"lost", "fished", "working", "burning"
]);

/**
 * Check the keys and the effect of an outcome
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 */
function checkOutcomeKeys(report, path, x) {
	for (const key of difference(keysOf(x), OUTCOME_KEYS)) {
		report.errors.push(`${path}: unknown key ${key}`);
	}
	if (Object.hasOwn(x, "effect") && !EFFECTS.has(x.effect)) {
		report.errors.push(`${path}: unknown effect ${pyStr(x.effect)}`);
	}
	if (get(x, "effect") === "occupied" && !truthy(get(x, "lostTime"))) {
		report.warnings.push(`${path}: occupied without lostTime`);
	}
	checkPetLove(report, path, x);
}

// A big event moves the love of a pet as much as a small event or a meal (1 to 5 points)
const MAX_PET_LOVE = 5;

/**
 * The pet love an outcome gives or takes: only for an outcome about the player's pet, and on the same scale as a meal
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 */
function checkPetLove(report, path, x) {
	if (!Object.hasOwn(x, "petLove")) {
		return;
	}
	const req = getOrEmpty(x, "requirements");
	if (!Number.isInteger(x.petLove) || x.petLove === 0) {
		report.errors.push(`${path}: petLove must be a non-zero integer`);
	}
	else if (Math.abs(x.petLove) > MAX_PET_LOVE) {
		report.warnings.push(`${path}: petLove ${x.petLove}: a big event moves the love of a pet by ${MAX_PET_LOVE} points at most, as much as a meal`);
	}
	if (!["validPetTypeIds", "petTags", "petRarity"].some(key => Object.hasOwn(req, key))) {
		report.errors.push(`${path}: petLove needs a pet condition (validPetTypeIds, petTags or petRarity): the outcome is about the player's pet`);
	}
}

/**
 * Check the mechanics of an outcome: keys, effect, city and destination constraints, materials, requirements
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{inp: any, neighbourTypes: Set<string>, pets: Map<number, unknown>, materials: Map<string, unknown>, acceptsPet?: boolean}} context with acceptsPet when the possibility has the canAcceptPet condition
 * @returns {boolean} whether the outcome is conditional
 */
export function checkOutcome(report, path, x, context) {
	checkOutcomeKeys(report, path, x);
	checkOutcomeTravel(report, path, x, context);
	checkOutcomeMaterials(report, path, x, context.materials);
	const sleepsInBed = x.useBed === true && get(x, "effect") === "sleeping";
	if (Object.hasOwn(x, "useBed") && !sleepsInBed) {
		report.errors.push(`${path}: useBed must be true and go with the sleeping effect (the player sleeps in a bed)`);
	}
	const req = getOrEmpty(x, "requirements");
	checkPetGift(report, path, x, context.acceptsPet);
	if (truthy(req)) {
		checkRequirementShapes(report, path, req);
		checkRequirementReferences(report, path, req, context);
		checkPriceCovered(report, path, x, req);
	}
	return isConditional(x);
}

function checkPetGift(report, path, x, acceptsPet) {
	if (!truthy(get(x, "givePet")) && !truthy(get(x, "randomPet"))) {
		return;
	}
	const hasRoom = get(getOrEmpty(x, "requirements"), "hasPet") === false || get(getOrEmpty(x, "condition"), "canAcceptPet") === true;
	if (!hasRoom && acceptsPet !== true) {
		report.errors.push(`${path}: gives a pet without "hasPet": false (or the canAcceptPet condition): a player who already has one would lose it`);
	}
}

// Up to this amount, a money requirement describes a nearly empty purse: below it, a minimum only covers the price
const NEARLY_EMPTY_PURSE = 5000;

/**
 * Warn of a money requirement that only makes sure the player can pay: the game never takes the money below zero
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {object} req requirements of the outcome
 */
function checkPriceCovered(report, path, x, req) {
	const minimum = get(getOrEmpty(req, "money"), "min");
	const paid = -get(x, "money", 0);
	if (minimum === null || !(paid > 0)) {
		return;
	}
	if (minimum <= Math.min(NEARLY_EMPTY_PURSE, 2 * paid)) {
		report.warnings.push(`${path}: the money min ${minimum} only covers the price, the game never takes the money below zero: remove it (a money requirement describes a purse, nearly empty or rich)`);
	}
}

/**
 * Whether an outcome is reserved to some players. Excluding the pets of the species the outcome eats keeps it the general case
 * @param {any} x outcome data
 * @returns {boolean}
 */
export function isConditional(x) {
	const req = getOrEmpty(x, "requirements");
	return keysOf(req).some(key => !["excludedPetTypeIds", "excludedIntroVariants", "excludedTraces"].includes(key) && truthy(req[key])) || Object.hasOwn(x, "consumeMaterials") || x.useBed === true;
}

const FIGHT_CONSEQUENCE_KEYS = new Set(["money", "health", "experience", "effect", "lostTime", "randomItem"]);

/**
 * Check the fight an outcome triggers: known monster, fixed level, energy condition and texts after the fight
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{texts: any, monsters: Set<string>}} context
 */
export function checkOutcomeFight(report, path, x, { texts, monsters }) {
	const fight = get(x, "fight");
	if (fight === null) {
		if (texts !== null) {
			report.errors.push(`${path}: texts after a fight, but the outcome triggers no fight`);
		}
		return;
	}
	checkFightData(report, path, fight, monsters);
	if (!(get(get(getOrEmpty(x, "requirements"), "energyPercent", {}), "min", 0) >= 1)) {
		report.errors.push(`${path}: a fight needs requirements.energyPercent.min (a player without energy cannot fight)`);
	}
	if (typeof get(texts ?? {}, "won") !== "string" || typeof get(texts ?? {}, "lost") !== "string") {
		report.errors.push(`${path}: a fight needs the texts fights.<outcome>.won and .lost`);
	}
}

function checkFightData(report, path, fight, monsters) {
	if (!monsters.has(get(fight, "monster"))) {
		report.errors.push(`${path}: unknown monster ${pyStr(get(fight, "monster"))}`);
	}
	if (!Number.isInteger(get(fight, "level")) || fight.level < 1) {
		report.errors.push(`${path}: the fight needs a fixed level (positive integer)`);
	}
	for (const key of ["won", "lost"].flatMap(side => keysOf(getOrEmpty(fight, side)))) {
		if (!FIGHT_CONSEQUENCE_KEYS.has(key)) {
			report.errors.push(`${path}: unknown fight consequence ${key}`);
		}
	}
}
