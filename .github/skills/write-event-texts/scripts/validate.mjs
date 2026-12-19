/**
 * Validate a rewritten event: <work>/out/<id>.json against <work>/input/<id>.json.
 *
 * Usage:
 *   node validate.mjs <event id> [--work <dir>]
 *
 * Prints "<n> outcomes, <m> conditional", then the errors and the warnings. Exits with 1 when there is an error.
 * Pets (id, rarity) and materials (id) come from Core/resources of the repository.
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import {
	entriesOf, isObject, keysOf, readJson, REPO_ROOT, workDirectory
} from "./common.mjs";
import {
	byCodePoint, difference, get, getOrEmpty, need, pyEqual, pyInt, pyRepr, pyStr, truthy
} from "./python.mjs";
import {
	checkCoverage, checkMonotony
} from "./coverage.mjs";
import { checkTexts } from "./texts.mjs";
import { checkConsistency } from "./consistency.mjs";
import {
	eventHints, globalImpact, loadBalanceContext
} from "./balance.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

const OUTCOME_KEYS = new Set([
	"condition", "requirements", "lostTime", "health", "karma", "effect", "money", "energy", "gems", "tokens", "bonusExperience",
	"bonusPoints", "randomItem", "randomPet", "givePet", "oneshot", "nextEvent", "mapTypesDestination", "mapTypesExcludeDestination",
	"mapLink", "goBackToPreviousMap", "avoidPreviousMap", "timeGain", "forceStayInCity", "forceLeaveCity", "tags", "consumeMaterials", "giveMaterials", "fight", "useBed", "petLove",
	"introVariant", "removeIntroVariant"
]);
const FIGHT_CONSEQUENCE_KEYS = new Set(["money", "health", "experience", "effect", "lostTime", "randomItem"]);
const REQ_RANGES = ["level", "karma", "health", "attack", "defense", "speed", "energyPercent", "money", "petRarity", "cookingLevel", "weaponLevel", "armorLevel"];
const REQ_LISTS = ["validClassIds", "validPetTypeIds", "excludedPetTypeIds", "petTags", "weaponTags", "badges", "excludedIntroVariants", "traces", "excludedTraces"];
const REQ_KEYS = new Set([...REQ_RANGES, ...REQ_LISTS, "campaignCurrentMissionId", "materials", "enchantment", "introVariant", "hasPet"]);
const MATERIAL_FILTERS = new Set(["type", "rarity", "ids", "quantity"]);
const MATERIAL_TYPES = new Set(["metal", "alloy", "nature", "spiritual", "magic", "leather", "rope", "poison", "explosive", "wood"]);
const ENCHANT_TYPES = new Set(["damage", "health", "defense", "speed", "magic", "other"]);
const ENCHANT_KINDS = new Set([
	"pvpAttack", "pveAttack", "allAttack", "defense", "speed", "maxEnergy", "baseBreath", "maxBreath", "burnedDamage", "frozenDamage", "poisonedDamage"
]);
const ENCHANT_FILTERS = new Set(["slot", "types", "kinds", "level"]);
const EFFECTS = new Set([
	"occupied", "sleeping", "drunk", "freezing", "feetHurt", "hurt", "sick", "jailed", "injured", "starving", "confounded", "scared",
	"lost", "fished", "working", "burning"
]);
/**
 * Maps where a recurring character never appears, as decided by the canBeExecuted of his small event (Core/src/core/smallEvents)
 */
const CHARACTER_EXCLUDED_MAPS = [
	{
		name: "Moltiar", mapIds: [15], reason: "badPet keeps him away from Mont Célestrum, where Talvar lives"
	}
];
/**
 * Pets of the game: id -> { name, rarity, tags } (pet 0 is "no pet")
 * @returns {Map<number, {name: string, rarity: number, tags: string[]}>}
 */
function loadPets() {
	const names = readJson(join(REPO_ROOT, "Lang/fr/models.json")).pets;
	const directory = join(REPO_ROOT, "Core/resources/pets");
	return new Map(readdirSync(directory).filter(file => file.endsWith(".json"))
		.map(file => {
			const id = Number(basename(file, ".json"));
			const { rarity, tags } = readJson(join(directory, file));
			return [id, { name: names[`${id}_male`], rarity, tags: tags ?? [] }];
		}));
}

/**
 * Badges an event outcome may depend on, read from EVENT_OUTCOME_BADGES in Lib/src/types/Badge.ts
 * @returns {Set<string>}
 */
function loadEventBadges() {
	const source = readFileSync(join(REPO_ROOT, "Lib/src/types/Badge.ts"), "utf8");
	const values = new Map([...source.matchAll(/(\w+) = "(\w+)"/gu)].map(([, key, value]) => [key, value]));
	const list = source.match(/EVENT_OUTCOME_BADGES = \[([^\]]*)\]/u)?.[1] ?? "";
	return new Set([...list.matchAll(/Badge\.(\w+)/gu)].map(([, key]) => values.get(key)));
}

/**
 * Tags carried by at least one weapon of the game
 * @returns {Set<string>}
 */
function loadWeaponTags() {
	const directory = join(REPO_ROOT, "Core/resources/weapons");
	return new Set(readdirSync(directory).filter(file => file.endsWith(".json"))
		.flatMap(file => readJson(join(directory, file)).tags ?? []));
}

/**
 * Ids of the monsters of the game
 * @returns {Set<string>}
 */
function loadMonsters() {
	return new Set(readdirSync(join(REPO_ROOT, "Core/resources/monsters")).filter(file => file.endsWith(".json"))
		.map(file => basename(file, ".json")));
}

/**
 * Traces each event leaves (the intro variants of its outcomes), read in Core/resources/events, then in the work directory
 * for the events being rewritten
 * @param {string} work work directory
 * @returns {Map<number, Set<string>>}
 */
function loadEventTraces(work) {
	const traces = new Map();
	for (const directory of [join(REPO_ROOT, "Core/resources/events"), join(work, "out")]) {
		for (const file of readdirSync(directory).filter(name => name.endsWith(".json"))) {
			const json = readJson(join(directory, file));
			const data = directory.endsWith("out") ? getOrEmpty(json, "data") : json;
			traces.set(Number(basename(file, ".json")), new Set(entriesOf(get(data, "possibilities", {}))
				.flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).map(([, x]) => get(x, "introVariant")))
				.filter(variant => typeof variant === "string")));
		}
	}
	return traces;
}

/**
 * Materials of the game: id -> { name, type, rarity }
 * @returns {Map<string, {name: string, type: string, rarity: number}>}
 */
function loadMaterials() {
	const names = readJson(join(REPO_ROOT, "Lang/fr/models.json")).materials;
	const directory = join(REPO_ROOT, "Core/resources/materials");
	return new Map(readdirSync(directory).filter(file => file.endsWith(".json"))
		.map(file => {
			const id = basename(file, ".json");
			const { type, rarity } = readJson(join(directory, file));
			return [id, { name: names[id], type, rarity }];
		}));
}

/**
 * Collected problems of an event: errors block the rewrite, warnings are advice
 * @typedef {{errors: string[], warnings: string[]}} Report
 */

/**
 * Check a material filter: known keys, type and ids
 * @param {Report} report
 * @param {string} path
 * @param {object} filter
 * @param {Map<string, unknown>} materials
 */
function checkMaterialFilter(report, path, filter, materials) {
	const unknown = difference(keysOf(filter), MATERIAL_FILTERS);
	if (unknown.size > 0) {
		report.errors.push(`${path}: unknown filter ${pyRepr(unknown)}`);
	}
	if (Object.hasOwn(filter, "type") && !MATERIAL_TYPES.has(filter.type)) {
		report.errors.push(`${path}: unknown material type ${pyStr(filter.type)}`);
	}
	for (const id of get(filter, "ids", []).filter(materialId => !materials.has(pyStr(materialId)))) {
		report.errors.push(`${path}: unknown material ${pyStr(id)}`);
	}
}

/**
 * Whether a material quantity is a positive integer (Python's True counts as 1)
 * @param {unknown} quantity
 * @returns {boolean}
 */
function isPositiveQuantity(quantity) {
	if (quantity === true) {
		return true;
	}
	return Number.isInteger(quantity) && quantity > 0;
}

/**
 * Check the materials an outcome consumes or gives
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {Map<string, unknown>} materials
 */
function checkOutcomeMaterials(report, path, x, materials) {
	for (const field of ["consumeMaterials", "giveMaterials"].filter(key => Object.hasOwn(x, key))) {
		// Only consumeMaterials may list several filters (wood and metal, for instance)
		const filters = field === "consumeMaterials" && Array.isArray(x[field]) ? x[field] : [x[field]];
		for (const filter of filters) {
			checkMaterialTransfer(report, `${path}.${field}`, filter, materials);
		}
	}
}

function checkMaterialTransfer(report, path, filter, materials) {
	checkMaterialFilter(report, path, filter, materials);
	if (!isPositiveQuantity(get(filter, "quantity"))) {
		report.errors.push(`${path}: quantity must be a positive integer`);
	}
}

/**
 * Whether a requirement range is malformed: not an object, or min above max
 * @param {unknown} range
 * @returns {boolean}
 */
function isBadRange(range) {
	if (!isObject(range)) {
		return true;
	}
	const hasBothBounds = get(range, "min") !== null && get(range, "max") !== null;
	return hasBothBounds && range.min > range.max;
}

/**
 * Whether a value is a list with at least one element
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonEmptyList(value) {
	return Array.isArray(value) && value.length > 0;
}

/**
 * Check the enchantment requirement: known filters, slot, types and kinds
 * @param {Report} report
 * @param {string} path
 * @param {object} enchantment
 */
function checkEnchantmentRequirement(report, path, enchantment) {
	const unknown = difference(keysOf(enchantment), ENCHANT_FILTERS);
	if (unknown.size > 0) {
		report.errors.push(`${path}: unknown enchantment filter ${pyRepr(unknown)}`);
	}
	if (![null, "weapon", "armor"].includes(get(enchantment, "slot"))) {
		report.errors.push(`${path}: enchantment slot must be weapon or armor`);
	}
	for (const type of difference(get(enchantment, "types", []), ENCHANT_TYPES)) {
		report.errors.push(`${path}: unknown enchantment type ${pyStr(type)}`);
	}
	for (const kind of difference(get(enchantment, "kinds", []), ENCHANT_KINDS)) {
		report.errors.push(`${path}: unknown enchantment kind ${pyStr(kind)}`);
	}
}

/**
 * Check the shape of the requirements: known keys, valid ranges and non-empty lists
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 */
function checkRequirementShapes(report, path, req) {
	for (const key of difference(keysOf(req), REQ_KEYS)) {
		report.errors.push(`${path}: unknown requirement ${key}`);
	}
	if (Object.hasOwn(req, "hasPet") && typeof req.hasPet !== "boolean") {
		report.errors.push(`${path}: hasPet must be true or false`);
	}
	for (const key of REQ_RANGES.filter(rangeKey => get(req, rangeKey) !== null && isBadRange(req[rangeKey]))) {
		report.errors.push(`${path}: bad range for ${key}`);
	}
	for (const key of REQ_LISTS.filter(listKey => Object.hasOwn(req, listKey) && !isNonEmptyList(req[listKey]))) {
		report.errors.push(`${path}: ${key} must be a non-empty list`);
	}
}

/**
 * Check that the pets, materials and enchantments the requirements name exist in the game
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 * @param {{pets: Map<number, {tags: string[]}>, materials: Map<string, unknown>}} game
 */
function checkRequirementReferences(report, path, req, game) {
	const isUnknownPet = petId => !game.pets.has(typeof petId === "boolean" ? Number(petId) : petId);
	for (const petId of [...get(req, "validPetTypeIds", []), ...get(req, "excludedPetTypeIds", [])].filter(isUnknownPet)) {
		report.errors.push(`${path}: unknown pet ${pyStr(petId)}`);
	}
	for (const badge of get(req, "badges", []).filter(eventBadge => !game.eventBadges.has(eventBadge))) {
		report.errors.push(`${path}: ${pyStr(badge)} is not an event outcome badge (EVENT_OUTCOME_BADGES)`);
	}
	for (const tag of get(req, "weaponTags", []).filter(weaponTag => !game.weaponTags.has(weaponTag))) {
		report.errors.push(`${path}: no weapon has the tag ${pyStr(tag)}`);
	}
	const carriedTags = new Set([...game.pets.values()].flatMap(pet => pet.tags));
	for (const tag of get(req, "petTags", []).filter(petTag => !carriedTags.has(petTag))) {
		report.errors.push(`${path}: no pet has the tag ${pyStr(tag)}`);
	}
	const materialFilter = get(req, "materials");
	if (materialFilter !== null) {
		checkMaterialFilter(report, `${path}.requirements.materials`, materialFilter, game.materials);
	}
	const enchantment = get(req, "enchantment");
	if (enchantment !== null) {
		checkEnchantmentRequirement(report, path, enchantment);
	}
	checkTraceReferences(report, path, req, game);
}

/**
 * Check that the traces of other events the requirements read exist: another event leaves them
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 * @param {{inp: object, eventTraces: Map<number, Set<string>>}} game
 */
function checkTraceReferences(report, path, req, game) {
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
 * Check where an outcome sends the player: city stay only in a city, destination among the neighbours
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{inp: any, neighbourTypes: Set<string>}} context
 */
function checkOutcomeTravel(report, path, x, context) {
	const changesCityStay = truthy(get(x, "forceStayInCity")) || truthy(get(x, "forceLeaveCity"));
	if (changesCityStay && !truthy(need(context.inp, "isCity"))) {
		report.errors.push(`${path}: forceStayInCity/forceLeaveCity outside a city`);
	}
	const destinations = get(x, "mapTypesDestination");
	if (truthy(destinations) && !Array.from(destinations).some(type => context.neighbourTypes.has(type))) {
		report.errors.push(`${path}: no neighbour of type ${pyStr(destinations)}`);
	}
	// Only a destination drawn among map types can leave the previous map out: a forced link or a U-turn goes where it says
	if (Object.hasOwn(x, "avoidPreviousMap") && !canAvoidPreviousMap(x, destinations)) {
		report.errors.push(`${path}: avoidPreviousMap must be true and go with mapTypesDestination, without goBackToPreviousMap or mapLink`);
	}
}

function canAvoidPreviousMap(x, destinations) {
	const fixedDestination = get(x, "goBackToPreviousMap") === true || Object.hasOwn(x, "mapLink");
	return x.avoidPreviousMap === true && truthy(destinations) && !fixedDestination;
}

/**
 * Check the mechanics of an outcome: keys, effect, city and destination constraints, materials, requirements
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{inp: any, neighbourTypes: Set<string>, pets: Map<number, unknown>, materials: Map<string, unknown>, acceptsPet?: boolean}} context with acceptsPet when the possibility has the canAcceptPet condition
 * @returns {boolean} whether the outcome is conditional
 */
function checkOutcome(report, path, x, context) {
	checkOutcomeKeys(report, path, x);
	checkOutcomeTravel(report, path, x, context);
	checkOutcomeMaterials(report, path, x, context.materials);
	if (Object.hasOwn(x, "useBed") && (x.useBed !== true || get(x, "effect") !== "sleeping")) {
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
	if (minimum !== null && paid > 0 && minimum <= Math.min(NEARLY_EMPTY_PURSE, 2 * paid)) {
		report.warnings.push(`${path}: the money min ${minimum} only covers the price, the game never takes the money below zero: remove it (a money requirement describes a purse, nearly empty or rich)`);
	}
}

/**
 * Whether an outcome is reserved to some players. Excluding the pets of the species the outcome eats keeps it the general case
 * @param {any} x outcome data
 * @returns {boolean}
 */
function isConditional(x) {
	const req = getOrEmpty(x, "requirements");
	return keysOf(req).some(key => !["excludedPetTypeIds", "excludedIntroVariants", "excludedTraces"].includes(key) && truthy(req[key])) || Object.hasOwn(x, "consumeMaterials") || x.useBed === true;
}

/**
 * Check the fight an outcome triggers: known monster, fixed level, energy condition and texts after the fight
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {{texts: any, monsters: Set<string>}} context
 */
function checkOutcomeFight(report, path, x, { texts, monsters }) {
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
function checkOutcomeTimeGain(report, path, x, { text, places }) {
	const timeGain = get(x, "timeGain");
	if (timeGain === null) {
		if (text !== null) {
			report.errors.push(`${path}: a timeGains text, but the outcome gains no time`);
		}
		return;
	}
	if (!Number.isInteger(timeGain) || timeGain < 1) {
		report.errors.push(`${path}: timeGain must be a positive number of minutes`);
	}
	checkTimeGainTrip(report, path, x, places);
	if (typeof text !== "string") {
		report.errors.push(`${path}: a time gain needs the text timeGains.<outcome>, told by a small event at the first report of the trip`);
	}
}

function checkTimeGainTrip(report, path, x, places) {
	const timeGain = x.timeGain;
	if (!truthy(get(x, "mapTypesDestination")) && !Object.hasOwn(x, "mapLink")) {
		report.errors.push(`${path}: a time gain needs a forced destination (mapTypesDestination or mapLink), so that the trip starts right after the outcome`);
	}
	const delaying = KEYS_DELAYING_THE_TRIP.filter(key => Object.hasOwn(x, key));
	if (delaying.length > 0) {
		report.errors.push(`${path}: a time gain goes without ${delaying.join(", ")}: the trip must start right after the outcome`);
	}
	const types = get(x, "mapTypesDestination", []);
	const trips = Object.values(places).flatMap(neighbours => neighbours.filter(neighbour => types.includes(neighbour.type)).map(neighbour => neighbour.minutes));
	if (trips.length > 0 && timeGain > Math.min(...trips) * TIME_GAIN_MAX_TRIP_SHARE) {
		report.errors.push(`${path}: timeGain ${timeGain} min, more than half of the shortest trip it can start (${Math.min(...trips)} min): the player walks part of the way`);
	}
}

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
function checkTierVariety(report, dp) {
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
 * Words naming a person: an outcome where the player deals with someone almost always changes the karma
 */
const PERSON = /\b(marchande?s?|gardes?|aubergiste|forgeron|pêcheu(?:r|se)s?|voyageu(?:r|se)s?|inconnue?s?|hommes?|femmes?|enfants?|villageois(?:es?)?|paysan(?:ne)?s?|brigands?|bandits?|capitaine|ermite|vieillard|vieille|duc|princesse|chevaliers?|soldats?|moine|sorcière|mendiant|vagabond|charretier|berger|bergère|bûcheron|chasseurs?|pirates?|équipage|marins?|courtier|(?<!en )passants?|habitants|propriétaires?|cuisinier|clients?|noble|seigneur|sergent|mercenaires?|complices?|gamins?|ivrogne|musicien|barde|spectateurs?|comédiens?|fermiers?|fermière|guérisseu(?:r|se)|alchimiste|messager|pèlerins?|caravaniers?|nomades?|tavernier|serveuse|apprenti|écuyer)\b/iu;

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
function checkOrdinaryFoes(report, dp, tp) {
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
function checkAmplitude(report, dp) {
	const outcomes = entriesOf(dp).flatMap(([, possibility]) => entriesOf(get(possibility, "outcomes", {})).map(([, x]) => x));
	const results = outcomes.flatMap(x => [x, get(get(x, "fight", {}), "won", {}), get(get(x, "fight", {}), "lost", {})]);
	const losses = results.map(x => get(x, "health", 0)).filter(health => health < 0);
	const worst = Math.min(0, ...losses);
	if (losses.length > 0 && worst > SEVERE_LOSS && !results.some(x => get(x, "effect") === "injured")) {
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

/**
 * Outcomes whose text names a person but whose data leaves the karma unchanged
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 */
function checkKarmaOfPeople(report, dp, tp) {
	const missing = entriesOf(dp).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.filter(([outcome, x]) => !get(x, "karma") && PERSON.test(String(get(get(get(tp, name, {}), "outcomes", {}), outcome, ""))))
		.map(([outcome]) => `${name}.${outcome}`));
	if (missing.length > 0) {
		report.warnings.push(`${missing.length} outcomes name a person without changing the karma (almost every interaction with someone does): ${missing.join(", ")}`);
	}
}

// Poultry: a player who keeps one would not pluck and roast its kin
const POULTRY_PETS = [10, 12, 19, 33, 53, 59, 62, 68, 92, 97];

/**
 * Animals the player hunts, cooks or eats, and the pets of the same species, which must not see the outcome
 */
const SAME_SPECIES = [
	{ animal: /\b(lapins?|lièvres?|lapereaux?)\b/iu, pets: [7] },
	{ animal: /\b(sangliers?|marcassins?|porcs?|cochons?|jambons?)\b/iu, pets: [9, 29] },
	{ animal: /\b(faisans?|poulets?|poules?|volailles?|canards?|oies?|dindons?|dindes?|cailles?|perdrix|pigeons?)\b/iu, pets: POULTRY_PETS },
	{ animal: /\bcombats? de coqs\b/iu, pets: [10, 92] },
	{ animal: /\brenards?\b/iu, pets: [20] },
	{ animal: /\bcrabes?\b/iu, pets: [86] },
	{ animal: /\bcrevettes?\b/iu, pets: [80] },
	{ animal: /\bhomards?\b/iu, pets: [81] },
	{ animal: /\bescargots?\b/iu, pets: [85] },
	{ animal: /\bpoulpes?\b/iu, pets: [71] },
	{ animal: /\b(moutons?|agneaux?|béliers?)\b/iu, pets: [17] },
	{ animal: /\b(chèvres?|boucs?|chevreaux?)\b/iu, pets: [18] },
	{ animal: /\b(bœufs?|vaches?|veaux?)\b/iu, pets: [8] },
	{ animal: /\b(cerfs?|chevreuils?|biches?)\b/iu, pets: [87, 98] },
	{ animal: /\btortues?\b/iu, pets: [14] }
];

// What the player does (the -ez form of the vouvoiement) or what ends on a plate, not what a character wants to do
const EATS_OR_HUNTS = /(\b(?:mangez|dévorez|plumez|abattez|dépecez|chassez|débusquez|traquez|faites (?:griller|rôtir|cuire|frire))\b|\b(?:grillée?s?|rôtie?s?|frite?s?|ragoût|soupe|gigot|brochettes?|combats? de coqs)\b)/iu;

/**
 * Outcomes where the player hunts, cooks or eats an animal kept as a pet, without excluding that pet (excludedPetTypeIds)
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 * @param {Map<number, {tags: string[]}>} pets
 */
function checkSameSpeciesPets(report, dp, tp, pets) {
	const found = entriesOf(dp).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {})).flatMap(([outcome, x]) => {
		const text = String(get(get(get(tp, name, {}), "outcomes", {}), outcome, ""));
		const req = getOrEmpty(x, "requirements");
		// An outcome written for one pet stages that pet on purpose
		if (!EATS_OR_HUNTS.test(text) || Object.hasOwn(req, "validPetTypeIds")) {
			return [];
		}
		const tags = get(req, "petTags", null);
		const excluded = new Set(get(req, "excludedPetTypeIds", []));
		const missing = SAME_SPECIES.filter(({ animal }) => animal.test(text))
			.flatMap(({ pets: ids }) => ids)
			.filter(id => !excluded.has(id) && (tags === null || tags.some(tag => pets.get(id)?.tags.includes(tag))));
		return missing.length > 0 ? [`${name}.${outcome} [${[...new Set(missing)].join(", ")}]`] : [];
	}));
	if (found.length > 0) {
		report.warnings.push(`${found.length} outcomes hunt, cook or eat an animal that a player may have as a pet: hide them from that pet with excludedPetTypeIds: ${found.join("; ")}`);
	}
}

// A pet follows a smell: what it digs up or pulls out smells of something, or the text says whose scent it follows
const SNIFFS = /\b(?:flair\w*|renifl\w*)|\ble nez (?:dans|au sol|à terre|contre)\b/iu;
const DUG_UP = /\b(?:gratt\w*|creus\w*|déterr\w*|dégag\w*|tire au jour|en sort)\b/iu;
const SCENTLESS_FIND = /\b(?:bourses?|coffrets?|magots?|trésors?|sacs?)\b/iu;
const SMELL = /\b(?:odeurs?|sent(?:ait|ent)?|parfums?|viandes?|pain|nourriture|sang|fromages?|lard|truffes?|mains|souris|rats?|mulots?|gibier|miel)\b/iu;

/**
 * Pet outcomes where the pet sniffs out and digs up a purse, a box or a bag, which smell of nothing
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 */
function checkScentFinds(report, dp, tp) {
	const found = entriesOf(dp).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.filter(([outcome, x]) => {
			const req = getOrEmpty(x, "requirements");
			const text = String(get(get(get(tp, name, {}), "outcomes", {}), outcome, ""));
			return ["petTags", "validPetTypeIds", "petRarity"].some(key => Object.hasOwn(req, key))
				&& SNIFFS.test(text) && DUG_UP.test(text) && SCENTLESS_FIND.test(text) && !SMELL.test(text);
		})
		.map(([outcome]) => `${name}.${outcome}`));
	if (found.length > 0) {
		report.warnings.push(`${found.length} outcomes where a pet sniffs out a purse, a box or a bag, which smell of nothing: let it follow a smell (food, game, mushrooms, water, someone's scent): ${found.join(", ")}`);
	}
}

// Words saying the player is already at a place, not on the way to it
const ARRIVAL = "(?:vous arrivez|arrivée?|vous voilà|vous atteignez|vous débouchez|jusqu'au bas de|jusqu'au cœur de)";
// The edge, the foot or the gates of a place are still outside it
const OUTSIDE = /\b(?:lisière|pied|portes?|sortie|abords|entrée)\b/iu;

/**
 * Outcomes that send the player to a neighbour (mapTypesDestination, goBackToPreviousMap, mapLink)
 * but already say he is there: the game plays the trip after the outcome
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 * @param {any} inp
 */
function checkArrivalNarration(report, dp, tp, inp) {
	const names = Array.from(get(inp, "neighbours", [])).map(neighbour => String(get(neighbour, "name", ""))).filter(Boolean);
	const found = entriesOf(dp).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.filter(([outcome, x]) => {
			if (!truthy(get(x, "mapTypesDestination")) && get(x, "goBackToPreviousMap") !== true && !truthy(get(x, "mapLink"))) {
				return false;
			}
			const text = String(get(get(get(tp, name, {}), "outcomes", {}), outcome, ""));
			return names.some(place => {
				const match = new RegExp(`${ARRIVAL}((?:\\s+\\S+){0,4}?)\\s+${place.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`, "iu").exec(text);
				return match !== null && !OUTSIDE.test(match[1]);
			});
		})
		.map(([outcome]) => `${name}.${outcome}`));
	if (found.length > 0) {
		report.warnings.push(`${found.length} outcomes send the player to a neighbour but say he is already there: the game plays the trip after the outcome, tell the departure (vous continuez vers…, vous prenez la piste de…): ${found.join(", ")}`);
	}
}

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
	if (Object.hasOwn(condition, "level") && !(Number.isInteger(condition.level) && condition.level > 0)) {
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
function checkData(report, inp, out, game) {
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

/**
 * Check that no recurring character appears on a map his small event keeps him away from
 * @param {Report} report
 * @param {any} out writer output
 */
function checkCharacterPlaces(report, out) {
	const mapIds = new Set(get(getOrEmpty(out, "data"), "triggers", []).map(trigger => get(trigger, "mapId")));
	const texts = [get(out, "text", ""), ...entriesOf(get(out, "introVariants", {})).map(([, text]) => text)];
	for (const [, possibility] of entriesOf(get(out, "possibilities", {}))) {
		texts.push(...entriesOf(get(possibility, "outcomes", {})).map(([, text]) => text));
		for (const [, sides] of entriesOf(get(possibility, "fights", {}))) {
			texts.push(...entriesOf(sides).map(([, text]) => text));
		}
		texts.push(...entriesOf(get(possibility, "timeGains", {})).map(([, text]) => text));
	}
	for (const character of CHARACTER_EXCLUDED_MAPS) {
		if (character.mapIds.some(mapId => mapIds.has(mapId)) && texts.some(text => String(text).includes(character.name))) {
			report.errors.push(`${character.name} appears on map ${character.mapIds.join(", ")}: ${character.reason}`);
		}
	}
}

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

function eventOutcomes(possibilities) {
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
function checkIntroVariants(report, out, dp) {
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
function checkDraftIdeas(report, inp, out, pets) {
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
function checkOutcomeCounts(report, { total, conditional }, origPossibilities) {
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
function checkPossibilityIcons(report, icons, tp, origPossibilities) {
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
function checkEndIcons(report, icons, tp, origPossibilities) {
	const newEnd = difference(keysOf(get(get(tp, "end", {}), "outcomes", {})), keysOf(get(get(origPossibilities, "end", {}), "outcomes", {})));
	const endIcons = getOrEmpty(icons, "end");
	for (const outcome of [...newEnd].filter(endOutcome => !truthy(get(endIcons, endOutcome)))) {
		report.errors.push(`icons: missing emoji for new end outcome ${outcome}`);
	}
}

/**
 * Run the checks of an event
 * @param {any} inp workshop input
 * @param {any} out writer output
 * @param {{pets: Map<number, {rarity: number}>, materials: Map<string, unknown>, eventTraces: Map<number, Set<string>>}} game
 * @returns {{errors: string[], warnings: string[], total: number, conditional: number}}
 */
function validate(inp, out, game) {
	const orig = need(inp, "original");
	const origPossibilities = need(orig, "possibilities");
	const report = { errors: [], warnings: [] };
	checkTexts(report, out, orig);
	const counts = checkData(report, inp, out, {
		...game, weaponTags: loadWeaponTags(), eventBadges: loadEventBadges(), monsters: loadMonsters()
	});
	checkConsistency(report, out, game.pets);
	checkDraftIdeas(report, inp, out, game.pets);
	checkCharacterPlaces(report, out);
	checkOutcomeCounts(report, counts, origPossibilities);
	const icons = getOrEmpty(out, "icons");
	const tp = get(out, "possibilities", {});
	checkPossibilityIcons(report, icons, tp, origPossibilities);
	checkEndIcons(report, icons, tp, origPossibilities);
	if (!truthy(get(out, "notes"))) {
		report.warnings.push("notes: missing");
	}
	return { ...report, ...counts };
}

/**
 * How the rewritten event moves the global balance of the game, and the hints it crosses (scripts/balance.mjs)
 * @param {string} eventId
 * @param {object} data the event as it will be written in Core/resources/events
 * @returns {string[]}
 */
function balanceLines(eventId, data) {
	if (!data?.possibilities) {
		return ["no data to measure"];
	}
	const context = loadBalanceContext();
	return [
		...globalImpact(eventId, data, context),
		...eventHints(eventId, data, context).map(hint => `hint: ${hint}`)
	];
}

/**
 * @param {string[]} argv
 * @returns {number} exit code
 */
function main(argv) {
	const { values: options, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: { work: { type: "string" } }
	});
	if (positionals.length !== 1) {
		console.error("Usage: node validate.mjs <event id> [--work <dir>]");
		return 2;
	}
	const [eventId] = positionals;
	const work = workDirectory(options.work);
	const inp = readJson(join(work, "input", `${eventId}.json`));
	const out = readJson(join(work, "out", `${eventId}.json`));
	const {
		errors, warnings, total, conditional
	} = validate(inp, out, { pets: loadPets(), materials: loadMaterials(), eventTraces: loadEventTraces(work) });
	console.log(`${total} outcomes, ${conditional} conditional`);
	console.log([errors.length > 0 ? "ERRORS:" : "OK, no error", ...errors].join("\n  "));
	console.log([warnings.length > 0 ? "WARNINGS:" : "no warning", ...warnings].join("\n  "));
	console.log(["BALANCE (information: an event may stand out, the global bounds decide):", ...balanceLines(eventId, get(out, "data"))].join("\n  "));
	return errors.length > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
