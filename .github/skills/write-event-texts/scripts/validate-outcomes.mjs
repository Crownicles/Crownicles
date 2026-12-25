import { keysOf } from "./common.mjs";
import { difference, get, getOrEmpty, pyStr, truthy } from "./python.mjs";
import { isPositiveInteger } from "./validate-fields.mjs";
import { checkOutcomeMaterials, checkRequirementShapes, checkRequirementReferences } from "./validate-requirements.mjs";
import { checkOutcomeTravel } from "./validate-travel.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

const OUTCOME_KEYS = new Set([
	"condition", "requirements", "lostTime", "health", "karma", "effect", "money", "energy", "gems", "tokens", "bonusExperience",
	"bonusPoints", "randomItem", "randomPet", "givePet", "oneshot", "nextEvent", "mapTypesDestination", "mapTypesExcludeDestination",
	"mapLink", "goBackToPreviousMap", "avoidPreviousMap", "timeGain", "forceStayInCity", "forceLeaveCity", "tags", "consumeMaterials", "giveMaterials", "giveFood", "fight", "useBed", "petLove",
	"introVariant", "removeIntroVariant"
]);

const EFFECTS = new Set([
	"occupied", "sleeping", "drunk", "freezing", "feetHurt", "hurt", "sick", "jailed", "injured", "starving", "confounded", "scared",
	"lost", "fished", "working", "burning", "soaked", "wellFed"
]);

/**
 * Check the effect of an outcome
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 */
function checkEffect(report, path, x) {
	if (!EFFECTS.has(x.effect)) {
		report.errors.push(`${path}: unknown effect ${pyStr(x.effect)}`);
	}
	else if (x.effect === "occupied" && !truthy(get(x, "lostTime"))) {
		report.warnings.push(`${path}: occupied without lostTime`);
	}
	else if (truthy(get(x, "lostTime")) && !EFFECTS_WITH_LOST_TIME.has(x.effect)) {
		report.warnings.push(`${path}: lostTime is ignored with ${x.effect}, which has its own duration`);
	}
}

// Affections keep the trip going: their outcome may also make the player lose time. The other effects have their own duration
const EFFECTS_WITH_LOST_TIME = new Set([
	"occupied", "sleeping", "drunk", "freezing", "hurt", "sick", "injured", "starving", "confounded", "scared", "lost", "burning", "soaked", "wellFed"
]);

// A big event moves the love of a pet as much as a small event or a meal (1 to 5 points)
const MAX_PET_LOVE = 5;

function checkPetLoveAmount(report, path, amount) {
	if (!Number.isInteger(amount) || amount === 0) {
		report.errors.push(`${path}: petLove must be a non-zero integer`);
	}
	else if (Math.abs(amount) > MAX_PET_LOVE) {
		report.warnings.push(`${path}: petLove ${amount}: a big event moves the love of a pet by ${MAX_PET_LOVE} points at most, as much as a meal`);
	}
}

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
	checkPetLoveAmount(report, path, x.petLove);
	const req = getOrEmpty(x, "requirements");
	if (!["validPetTypeIds", "petTags", "petRarity"].some(key => Object.hasOwn(req, key))) {
		report.errors.push(`${path}: petLove needs a pet condition (validPetTypeIds, petTags or petRarity): the outcome is about the player's pet`);
	}
}

const PET_FOODS = new Set(["commonFood", "herbivorousFood", "carnivorousFood", "ultimateFood"]);

/**
 * The pet food an outcome gives to the guild of the player
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 */
function checkFood(report, path, x) {
	if (!Object.hasOwn(x, "giveFood")) {
		return;
	}
	if (!PET_FOODS.has(get(x.giveFood, "type"))) {
		report.errors.push(`${path}: unknown food ${pyStr(get(x.giveFood, "type"))}`);
	}
	if (!isPositiveInteger(get(x.giveFood, "quantity"))) {
		report.errors.push(`${path}: giveFood.quantity must be a positive integer`);
	}
}

function checkBed(report, path, x) {
	const sleepsInBed = x.useBed === true && get(x, "effect") === "sleeping";
	if (Object.hasOwn(x, "useBed") && !sleepsInBed) {
		report.errors.push(`${path}: useBed must be true and go with the sleeping effect (the player sleeps in a bed)`);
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
	for (const key of difference(keysOf(x), OUTCOME_KEYS)) {
		report.errors.push(`${path}: unknown key ${key}`);
	}
	if (Object.hasOwn(x, "effect")) {
		checkEffect(report, path, x);
	}
	checkPetLove(report, path, x);
	checkOutcomeTravel(report, path, x, context);
	checkOutcomeMaterials(report, path, x, context.materials);
	checkBed(report, path, x);
	checkFood(report, path, x);
	checkPetGift(report, path, x, context.acceptsPet);
	const req = getOrEmpty(x, "requirements");
	if (truthy(req)) {
		checkRequirementShapes(report, path, req);
		checkRequirementReferences(report, path, req, context);
		checkPriceCovered(report, path, x, req);
	}
	return isConditional(x);
}

function canAcceptPet(x, acceptsPet) {
	return acceptsPet === true || get(getOrEmpty(x, "requirements"), "hasPet") === false
		|| get(getOrEmpty(x, "condition"), "canAcceptPet") === true;
}

function checkPetGift(report, path, x, acceptsPet) {
	const givesPet = truthy(get(x, "givePet")) || truthy(get(x, "randomPet"));
	if (givesPet && !canAcceptPet(x, acceptsPet)) {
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
const FIGHT_SIDES = ["won", "lost"];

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
	checkFightRequirements(report, path, x, texts);
}

function checkFightRequirements(report, path, x, texts) {
	if (!(get(get(getOrEmpty(x, "requirements"), "energyPercent", {}), "min", 0) >= 1)) {
		report.errors.push(`${path}: a fight needs requirements.energyPercent.min (a player without energy cannot fight)`);
	}
	if (!FIGHT_SIDES.every(side => typeof get(texts, side) === "string")) {
		report.errors.push(`${path}: a fight needs the texts fights.<outcome>.won and .lost`);
	}
}

function checkFightData(report, path, fight, monsters) {
	if (!monsters.has(get(fight, "monster"))) {
		report.errors.push(`${path}: unknown monster ${pyStr(get(fight, "monster"))}`);
	}
	if (!isPositiveInteger(get(fight, "level"))) {
		report.errors.push(`${path}: the fight needs a fixed level (positive integer)`);
	}
	const consequences = FIGHT_SIDES.flatMap(side => keysOf(getOrEmpty(fight, side)));
	for (const key of consequences.filter(key => !FIGHT_CONSEQUENCE_KEYS.has(key))) {
		report.errors.push(`${path}: unknown fight consequence ${key}`);
	}
}
