import { join } from "node:path";
import { readJson, REPO_ROOT } from "./common.mjs";

const isRangeValid = (range, value) => !range || ((range.min ?? -Infinity) <= value && value <= (range.max ?? Infinity));
const allows = (options, value) => !options || options.includes(value);
const overlaps = (options, values) => !options || options.some(option => values.includes(option));

/**
 * Quantity of the profile's materials matching a filter (ids, type, rarity)
 */
function materialCount(profile, filter, materials) {
	return Object.entries(profile.materials)
		.filter(([id]) => {
			const material = materials[Number(id)];
			return material
				&& allows(filter.ids, Number(id))
				&& (!filter.type || material.type === filter.type)
				&& isRangeValid(filter.rarity, material.rarity);
		})
		.reduce((sum, [, quantity]) => sum + quantity, 0);
}

function isEnchantmentValid(requirement, profile) {
	const items = requirement.slot ? [profile[requirement.slot]] : [profile.weapon, profile.armor];
	return items.some(item => {
		const enchantment = item?.enchantment;
		return enchantment
			&& allows(requirement.types, enchantment.type)
			&& allows(requirement.kinds, enchantment.kind)
			&& isRangeValid(requirement.level, enchantment.level);
	});
}

const armoredClasses = new Map();

/**
 * Whether the class is tagged as armored in the game data
 */
function isArmoredClass(id) {
	if (!armoredClasses.has(id)) {
		armoredClasses.set(id, (readJson(join(REPO_ROOT, "Core", "resources", "classes", `${id}.json`)).tags ?? []).includes("armored"));
	}
	return armoredClasses.get(id);
}

/**
 * A profile does not record its items: its weapon is taken for granted, its heavy armor comes from its class
 */
function isEquipmentCarried(equipment, profile) {
	const isArmored = isArmoredClass(profile.class);
	return !(equipment.includes("heavyArmor") && !isArmored) && !(equipment.includes("light") && isArmored);
}

function isEquipmentValid(req, profile) {
	if (req.enchantment && !isEnchantmentValid(req.enchantment, profile)) {
		return false;
	}
	return overlaps(req.weaponTags, profile.weapon.tags) && isEquipmentCarried(req.equipment ?? [], profile);
}

function areResourcesValid(req, profile, materials) {
	if (req.materials && !isRangeValid(req.materials.quantity ?? { min: 1 }, materialCount(profile, req.materials, materials))) {
		return false;
	}
	return overlaps(req.badges, profile.badges);
}

/**
 * Whether the pet requirements accept the profile's pet. A profile measured before ownsPet was recorded owns a pet
 * when one is available: a pet away on an expedition counts as none there.
 */
function isPetValid(req, pet, ownsPet) {
	if (req.hasPet !== undefined && ownsPet !== req.hasPet) {
		return false;
	}
	if (!pet) {
		return ![req.validPetTypeIds, req.petRarity, req.petTags].some(Boolean);
	}
	if (!isPetTypeValid(req, pet)) {
		return false;
	}
	return isRangeValid(req.petRarity, pet.rarity) && overlaps(req.petTags, pet.tags);
}

function isPetTypeValid(req, pet) {
	const excluded = req.excludedPetTypeIds && req.excludedPetTypeIds.includes(pet.typeId);
	return !excluded && allows(req.validPetTypeIds, pet.typeId);
}

function areStatsValid(req, profile) {
	const ranges = [
		[req.level, profile.level], [req.health, profile.maxHealth], [req.karma, profile.karma], [req.defense, profile.defense],
		[req.attack, profile.attack], [req.speed, profile.speed], [req.money, profile.money], [req.cookingLevel, profile.cookingLevel],
		[req.weaponLevel, profile.weapon.level], [req.armorLevel, profile.armor.level], [req.energyPercent, profile.energyPercent]
	];
	return ranges.every(([range, value]) => isRangeValid(range, value))
		&& allows(req.validClassIds, profile.class);
}

function areRequirementsValid(req, profile, materials) {
	if (!areStatsValid(req, profile) || !isEquipmentValid(req, profile)) {
		return false;
	}
	// A balance profile carries no trace, of the event or of another one
	if ([req.campaignCurrentMissionId, req.introVariant, req.traces].some(value => value !== undefined)) {
		return false;
	}
	return isPetValid(req, profile.pet, profile.ownsPet ?? profile.pet !== null)
		&& areResourcesValid(req, profile, materials);
}

/**
 * Whether a profile can get an outcome: the rules of isOutcomeValidForPlayer (OutcomeRequirements.ts)
 */
export function isOutcomeValidForProfile(outcome, profile, materials) {
	if (outcome.useBed && !profile.bedAvailable) {
		return false;
	}
	const consumed = outcome.consumeMaterials ? [outcome.consumeMaterials].flat() : [];
	if (consumed.some(filter => materialCount(profile, filter, materials) < filter.quantity)) {
		return false;
	}
	return !outcome.requirements || areRequirementsValid(outcome.requirements, profile, materials);
}
