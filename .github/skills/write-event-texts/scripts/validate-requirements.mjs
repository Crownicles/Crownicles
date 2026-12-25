import { isObject, keysOf } from "./common.mjs";
import { difference, get, pyRepr, pyStr } from "./python.mjs";
import { isPositiveInteger } from "./validate-fields.mjs";
import { checkTraceReferences } from "./validate-variants.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

const REQ_RANGES = ["level", "karma", "health", "attack", "defense", "speed", "energyPercent", "money", "petRarity", "cookingLevel", "weaponLevel", "armorLevel"];
const REQ_LISTS = ["validClassIds", "validPetTypeIds", "excludedPetTypeIds", "petTags", "weaponTags", "equipment", "badges", "excludedIntroVariants", "traces", "excludedTraces"];
const REQ_KEYS = new Set([...REQ_RANGES, ...REQ_LISTS, "campaignCurrentMissionId", "materials", "enchantment", "introVariant", "hasPet"]);

const ENCHANT_TYPES = new Set(["damage", "health", "defense", "speed", "magic", "other"]);
const ENCHANT_KINDS = new Set([
	"pvpAttack", "pveAttack", "allAttack", "defense", "speed", "maxEnergy", "baseBreath", "maxBreath", "burnedDamage", "frozenDamage", "poisonedDamage"
]);
const ENCHANT_FILTERS = new Set(["slot", "types", "kinds", "level"]);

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

function checkFilterKeys(report, message, filter, allowed) {
	const unknown = difference(keysOf(filter), allowed);
	if (unknown.size > 0) {
		report.errors.push(`${message} ${pyRepr(unknown)}`);
	}
}

/**
 * Check the enchantment requirement: known filters, slot, types and kinds
 * @param {Report} report
 * @param {string} path
 * @param {object} enchantment
 */
function checkEnchantmentRequirement(report, path, enchantment) {
	checkFilterKeys(report, `${path}: unknown enchantment filter`, enchantment, ENCHANT_FILTERS);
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

function checkRequirementKeys(report, path, req) {
	for (const key of difference(keysOf(req), REQ_KEYS)) {
		report.errors.push(`${path}: unknown requirement ${key}`);
	}
	if (Object.hasOwn(req, "hasPet") && typeof req.hasPet !== "boolean") {
		report.errors.push(`${path}: hasPet must be true or false`);
	}
}

/**
 * Check the shape of the requirements: known keys, valid ranges and non-empty lists
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 */
export function checkRequirementShapes(report, path, req) {
	checkRequirementKeys(report, path, req);
	for (const key of REQ_RANGES.filter(rangeKey => get(req, rangeKey) !== null && isBadRange(req[rangeKey]))) {
		report.errors.push(`${path}: bad range for ${key}`);
	}
	for (const key of REQ_LISTS.filter(listKey => Object.hasOwn(req, listKey) && !isNonEmptyList(req[listKey]))) {
		report.errors.push(`${path}: ${key} must be a non-empty list`);
	}
}

function checkRequirementIds(report, path, req, game) {
	const isUnknownPet = petId => !game.pets.has(typeof petId === "boolean" ? Number(petId) : petId);
	for (const petId of [...get(req, "validPetTypeIds", []), ...get(req, "excludedPetTypeIds", [])].filter(isUnknownPet)) {
		report.errors.push(`${path}: unknown pet ${pyStr(petId)}`);
	}
	for (const badge of get(req, "badges", []).filter(eventBadge => !game.eventBadges.has(eventBadge))) {
		report.errors.push(`${path}: ${pyStr(badge)} is not an event outcome badge (EVENT_OUTCOME_BADGES)`);
	}
}

// What the text of an outcome can tell the player carries (OUTCOME_EQUIPMENT in Core/src/data/events/OutcomeEquipment.ts)
const EQUIPMENT = new Set(["weapon", "heavyArmor", "light"]);

function checkRequirementTags(report, path, req, game) {
	for (const asked of get(req, "equipment", []).filter(equipment => !EQUIPMENT.has(equipment))) {
		report.errors.push(`${path}: unknown equipment ${pyStr(asked)}`);
	}
	const petTags = new Set([...game.pets.values()].flatMap(pet => pet.tags));
	for (const [source, tags] of [["weapon", game.weaponTags], ["pet", petTags]]) {
		for (const tag of get(req, `${source}Tags`, []).filter(tag => !tags.has(tag))) {
			report.errors.push(`${path}: no ${source} has the tag ${pyStr(tag)}`);
		}
	}
}

/**
 * Check that the pets, materials and enchantments the requirements name exist in the game
 * @param {Report} report
 * @param {string} path
 * @param {object} req
 * @param {{pets: Map<number, {tags: string[]}>, materials: Map<string, unknown>}} game
 */
export function checkRequirementReferences(report, path, req, game) {
	checkRequirementIds(report, path, req, game);
	checkRequirementTags(report, path, req, game);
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

const MATERIAL_FILTERS = new Set(["type", "rarity", "ids", "quantity"]);
const MATERIAL_TYPES = new Set(["metal", "alloy", "nature", "spiritual", "magic", "leather", "rope", "poison", "explosive", "wood"]);

/**
 * Check a material filter: known keys, type and ids
 * @param {Report} report
 * @param {string} path
 * @param {object} filter
 * @param {Map<string, unknown>} materials
 */
function checkMaterialFilter(report, path, filter, materials) {
	checkFilterKeys(report, `${path}: unknown filter`, filter, MATERIAL_FILTERS);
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
	return quantity === true || isPositiveInteger(quantity);
}

/**
 * Check the materials an outcome consumes or gives
 * @param {Report} report
 * @param {string} path
 * @param {any} x outcome data
 * @param {Map<string, unknown>} materials
 */
export function checkOutcomeMaterials(report, path, x, materials) {
	// Only consumeMaterials may list several filters (wood and metal, for instance)
	if (Object.hasOwn(x, "consumeMaterials")) {
		for (const filter of [x.consumeMaterials].flat()) {
			checkMaterialTransfer(report, `${path}.consumeMaterials`, filter, materials);
		}
	}
	if (Object.hasOwn(x, "giveMaterials")) {
		checkMaterialTransfer(report, `${path}.giveMaterials`, x.giveMaterials, materials);
	}
}

function checkMaterialTransfer(report, path, filter, materials) {
	checkMaterialFilter(report, path, filter, materials);
	if (!isPositiveQuantity(get(filter, "quantity"))) {
		report.errors.push(`${path}: quantity must be a positive integer`);
	}
}
