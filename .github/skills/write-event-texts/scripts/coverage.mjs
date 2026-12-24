/**
 * Coverage of a possibility: every player profile must have at least one valid outcome
 */
import {
	byNumber, get, getOrEmpty, inRange, need, truthy
} from "./python.mjs";
import { keysOf } from "./common.mjs";


// The pet profile of a player whose pet is away on an expedition
const PET_AWAY = "away";
const BELONGING_FLAGS = [
	["enchantment", "hasEnchantment"],
	["weaponTags", "hasWeaponTags"],
	["equipment", "hasEquipment"],
	["badges", "hasBadges"]
];

/**
 * Where the player can arrive from when an outcome avoids the previous map: for each place of the event and each of its
 * neighbours taken as the map the player comes from, the arrival hides the outcome when that neighbour was its only destination
 * @param {any} x outcome data
 * @param {Record<string, {mapId: number, name: string, type: string}[]>} places neighbours of each place of the event
 * @returns {string[]} the arrivals hiding the outcome, as "place ← neighbour"
 */
function arrivalsHiding(x, places) {
	const types = get(x, "mapTypesDestination", []);
	return Object.entries(places).flatMap(([place, neighbours]) => neighbours
		.filter(origin => !neighbours.some(neighbour => neighbour.mapId !== origin.mapId && types.includes(neighbour.type)))
		.map(origin => `${place} ← ${origin.name}`));
}

/**
 * Requirements of each outcome, the consumed materials counting as a material requirement
 * @param {any[]} outs
 * @param {Record<string, {mapId: number, name: string, type: string}[]>} places neighbours of each place of the event
 * @returns {object[]}
 */
function coverageRequirements(outs, places) {
	return outs.map(x => {
		const requirements = truthy(get(x, "requirements")) ? { ...x.requirements } : {};
		if (Object.hasOwn(x, "consumeMaterials")) {
			const filters = Array.isArray(x.consumeMaterials) ? x.consumeMaterials : [x.consumeMaterials];
			requirements.materials = { quantity: { min: filters.reduce((sum, filter) => sum + need(filter, "quantity"), 0) } };
		}
		if (x.useBed === true) {
			requirements.bedAvailable = true;
		}
		if (x.avoidPreviousMap === true) {
			requirements.hidingArrivals = arrivalsHiding(x, places);
		}
		return requirements;
	});
}

/**
 * Values to try for a range requirement: the defaults, and each bound with its neighbours
 * @param {object[]} reqs
 * @param {string} key
 * @param {number[]} defaults
 * @returns {number[]}
 */
function boundaryValues(reqs, key, defaults) {
	const found = new Set(defaults);
	const bounds = reqs.flatMap(r => {
		const range = getOrEmpty(r, key);
		return [get(range, "min"), get(range, "max")];
	}).filter(value => value !== null);
	for (const value of bounds) {
		found.add(value).add(value - 1)
			.add(value + 1);
	}
	return [...found].sort(byNumber);
}

const TRACE_DIMENSION = "traceOfEvent";

/**
 * The traces of other events the requirements ask for or exclude
 * @param {object} r requirements
 * @returns {{eventId: number, introVariant: string}[]}
 */
function readTraces(r) {
	return [...get(r, "traces", []), ...get(r, "excludedTraces", [])];
}

/**
 * For each other event whose trace is read, the player carries none of its traces (null) or exactly one of them
 * @param {object[]} reqs
 * @returns {[string, (string | null)[]][]}
 */
function traceDimensions(reqs) {
	const traces = reqs.flatMap(readTraces);
	return [...new Set(traces.map(trace => trace.eventId))].sort(byNumber)
		.map(eventId => [`${TRACE_DIMENSION}${eventId}`, [null, ...new Set(traces.filter(trace => trace.eventId === eventId).map(trace => trace.introVariant))]]);
}

function petProfiles(reqs, pets) {
	// Pets listed by id, and every pet carrying a tag an outcome asks for
	const askedTags = new Set(reqs.flatMap(r => get(r, "petTags", [])));
	const taggedPets = [...pets].filter(([, pet]) => pet.tags.some(tag => askedTags.has(tag))).map(([id]) => id);
	const listedPets = [...new Set([...reqs.flatMap(r => [...get(r, "validPetTypeIds", []), ...get(r, "excludedPetTypeIds", [])]), ...taggedPets])].sort(byNumber);
	return [
		null,
		// A pet away on an expedition is owned (hasPet) but takes no part in the event
		...(reqs.some(r => Object.hasOwn(r, "hasPet")) ? [PET_AWAY] : []),
		...listedPets.filter(id => pets.has(id)).map(id => [id, pets.get(id).rarity]),
		...boundaryValues(reqs, "petRarity", [1, 8]).filter(rarity => rarity >= 1 && rarity <= 8)
			.map(rarity => [-1, rarity])
	];
}

function introVariants(reqs, leftVariants) {
	if (!reqs.some(r => Object.hasOwn(r, "introVariant") || Object.hasOwn(r, "excludedIntroVariants"))) {
		return [null];
	}
	const variants = new Set(leftVariants);
	for (const req of reqs) {
		if (Object.hasOwn(req, "introVariant")) {
			variants.add(req.introVariant);
		}
		for (const variant of get(req, "excludedIntroVariants", [])) {
			variants.add(variant);
		}
	}
	return [null, ...variants];
}

/**
 * Profiles of the dimensions to try: each key with the values to try
 * @param {object[]} reqs
 * @param {Map<number, {rarity: number, tags: string[]}>} pets
 * @param {string[]} [leftVariants] the intro variants the outcomes of the event leave
 * @returns {[string, unknown[]][]}
 */
function coverageDimensions(reqs, pets, leftVariants = []) {
	const uses = key => reqs.some(r => Object.hasOwn(r, key));
	const optionalLevel = (key, defaults) => (uses(key) ? boundaryValues(reqs, key, defaults) : [0]);
	const availability = key => uses(key) ? [false, true] : [true];

	// Extra dimensions only vary when an outcome uses them; materials and enchantment: the player has none, or has everything
	return [
		["level", boundaryValues(reqs, "level", [1, 200])],
		["karma", boundaryValues(reqs, "karma", [-500, 0, 500])],
		["health", boundaryValues(reqs, "health", [1, 1000])],
		["attack", boundaryValues(reqs, "attack", [0, 2000])],
		["defense", boundaryValues(reqs, "defense", [0, 2000])],
		["speed", boundaryValues(reqs, "speed", [0, 2000])],
		["money", boundaryValues(reqs, "money", [0, 10 ** 7])],
		["class", [...new Set([...reqs.flatMap(r => get(r, "validClassIds", [])), 0])].sort(byNumber)],
		["pet", petProfiles(reqs, pets)],
		["cooking", optionalLevel("cookingLevel", [0, 100])],
		["weaponLevel", optionalLevel("weaponLevel", [0, 10])],
		["armorLevel", optionalLevel("armorLevel", [0, 10])],
		["energyPercent", uses("energyPercent") ? boundaryValues(reqs, "energyPercent", [0, 100]).filter(value => value >= 0 && value <= 100) : [100]],
		["hasMaterials", availability("materials")],
		...BELONGING_FLAGS.map(([key, flag]) => [flag, availability(key)]),
		// The player carries no trace of the event, or one of the variants it leaves or its outcomes name
		["introVariant", introVariants(reqs, leftVariants)],
		["bedAvailable", availability("bedAvailable")],
		// The player comes from elsewhere (null), or from the only destination of an outcome avoiding the previous map
		["arrival", [null, ...new Set(reqs.flatMap(r => get(r, "hidingArrivals", [])))]],
		...traceDimensions(reqs)
	];
}

/**
 * Whether the traces of other events the requirements ask for and exclude accept the traces the profile carries
 * @param {object} r requirements
 * @param {object} profile
 * @returns {boolean}
 */
function areTracesCovered(r, profile) {
	const carried = trace => profile[`${TRACE_DIMENSION}${trace.eventId}`] === trace.introVariant;
	return get(r, "traces", []).every(carried) && !get(r, "excludedTraces", []).some(carried);
}

/**
 * Whether the equipment and cooking requirements accept the profile
 * @param {object} r requirements
 * @param {object} profile
 * @returns {boolean}
 */
function areLevelsCovered(r, profile) {
	return [["cookingLevel", profile.cooking], ["weaponLevel", profile.weaponLevel], ["armorLevel", profile.armorLevel], ["energyPercent", profile.energyPercent]]
		.every(([key, value]) => inRange(get(r, key), Math.max(value, 0)));
}

function areMaterialsCovered(r, profile) {
	if (!Object.hasOwn(r, "materials")) {
		return true;
	}
	const quantity = get(r.materials, "quantity");
	return inRange(truthy(quantity) ? quantity : { min: 1 }, profile.hasMaterials ? 10 ** 6 : 0);
}

function isIntroVariantCovered(r, profile) {
	if (Object.hasOwn(r, "introVariant") && profile.introVariant !== r.introVariant) {
		return false;
	}
	return !get(r, "excludedIntroVariants", []).includes(profile.introVariant);
}

/**
 * Whether the material and enchantment requirements accept the profile
 * @param {object} r requirements
 * @param {object} profile
 * @returns {boolean}
 */
function areBelongingsCovered(r, profile) {
	return areMaterialsCovered(r, profile)
		&& BELONGING_FLAGS.every(([key, flag]) => !Object.hasOwn(r, key) || profile[flag]);
}

/**
 * Whether the level, karma, health and fight stat requirements accept the profile
 * @param {object} r requirements
 * @param {object} profile
 * @returns {boolean}
 */
function areStatsCovered(r, profile) {
	return ["level", "karma", "health", "attack", "defense", "speed", "money"].every(key => inRange(get(r, key), profile[key]));
}

/**
 * Whether the class requirement accepts the class of the profile
 * @param {object} r requirements
 * @param {number} cls
 * @returns {boolean}
 */
function isClassCovered(r, cls) {
	return !Object.hasOwn(r, "validClassIds") || r.validClassIds.includes(cls);
}

/**
 * Whether the pet type requirement accepts the pet of the profile
 * @param {object} r requirements
 * @param {[number, number] | null} pet type and rarity, null without pet
 * @returns {boolean}
 */
function isPetTypeCovered(r, pet) {
	if (pet === null) {
		return !Object.hasOwn(r, "validPetTypeIds");
	}
	if (get(r, "excludedPetTypeIds", []).includes(pet[0])) {
		return false;
	}
	return !Object.hasOwn(r, "validPetTypeIds") || r.validPetTypeIds.includes(pet[0]);
}

/**
 * Whether the pet ownership requirement accepts the profile: a pet away on an expedition is owned
 * @param {object} r requirements
 * @param {[number, number] | string | null} pet type and rarity, PET_AWAY on an expedition, null without pet
 * @returns {boolean}
 */
function isPetOwnershipCovered(r, pet) {
	return !Object.hasOwn(r, "hasPet") || (pet !== null) === r.hasPet;
}

/**
 * Whether the pet tag requirement accepts the pet of the profile (a pet known only by its rarity has no tag)
 * @param {object} r requirements
 * @param {[number, number] | null} pet type and rarity, null without pet
 * @param {Map<number, {tags: string[]}>} pets
 * @returns {boolean}
 */
function isPetTagCovered(r, pet, pets) {
	if (!Object.hasOwn(r, "petTags")) {
		return true;
	}
	const tags = pet === null ? [] : pets.get(pet[0])?.tags ?? [];
	return r.petTags.some(tag => tags.includes(tag));
}

/**
 * Whether the pet rarity requirement accepts the pet of the profile
 * @param {object} r requirements
 * @param {[number, number] | null} pet type and rarity, null without pet
 * @returns {boolean}
 */
function isPetRarityCovered(r, pet) {
	if (!Object.hasOwn(r, "petRarity")) {
		return true;
	}
	return pet !== null && inRange(r.petRarity, pet[1]);
}

function isPetCovered(r, pet, pets) {
	const availablePet = pet === PET_AWAY ? null : pet;
	return isPetOwnershipCovered(r, pet)
		&& isPetTypeCovered(r, availablePet)
		&& isPetRarityCovered(r, availablePet)
		&& isPetTagCovered(r, availablePet, pets);
}

function isVisitCovered(r, profile) {
	return isIntroVariantCovered(r, profile)
		&& (!Object.hasOwn(r, "bedAvailable") || profile.bedAvailable)
		&& areTracesCovered(r, profile);
}

function isPlayerCovered(r, profile, pets) {
	return areStatsCovered(r, profile)
		&& isClassCovered(r, profile.class)
		&& isPetCovered(r, profile.pet, pets);
}

/**
 * Whether an outcome with these requirements is valid for the profile
 * @param {object} r requirements
 * @param {object} profile
 * @param {Map<number, {tags: string[]}>} pets
 * @returns {boolean}
 */
function isProfileCovered(r, profile, pets) {
	if (!areLevelsCovered(r, profile) || !areBelongingsCovered(r, profile)) {
		return false;
	}
	if (!isVisitCovered(r, profile) || !isPlayerCovered(r, profile, pets)) {
		return false;
	}
	return !get(r, "hidingArrivals", []).includes(profile.arrival) && !Object.hasOwn(r, "campaignCurrentMissionId");
}

/**
 * Error describing a profile no outcome covers
 * @param {string} name possibility
 * @param {object} profile
 * @returns {string}
 */
function uncoveredProfileError(name, profile) {
	const { pet } = profile;
	return `${name}: no valid outcome for level=${profile.level} karma=${profile.karma} health=${profile.health} attack=${profile.attack} defense=${profile.defense} speed=${profile.speed} money=${profile.money} class=${profile.class} pet=${pet === null ? "None" : pet === PET_AWAY ? "away" : `(${pet[0]}, ${pet[1]})`}`
		+ ` cooking=${profile.cooking} weaponLevel=${profile.weaponLevel} armorLevel=${profile.armorLevel} energy=${profile.energyPercent}% materials=${profile.hasMaterials ? "oui" : "aucun"} enchantment=${profile.hasEnchantment ? "oui" : "aucun"} bed=${profile.bedAvailable ? "libre" : "en recharge"}`
		+ ` trace=${profile.introVariant ?? "aucune"}`
		+ (profile.arrival ? ` arrivée=${profile.arrival}` : "")
		+ keysOf(profile).filter(key => key.startsWith(TRACE_DIMENSION))
			.map(key => ` trace de l'event ${key.slice(TRACE_DIMENSION.length)}=${profile[key] ?? "aucune"}`)
			.join("");
}

/**
 * Every profile of the cartesian product of the dimensions, the last one varying fastest (itertools.product)
 * @param {[string, unknown[]][]} dims
 * @returns {Generator<object>}
 */
function* profilesOf(dims) {
	const indexes = dims.map(() => 0);
	for (;;) {
		yield Object.fromEntries(dims.map(([key, values], i) => [key, values[indexes[i]]]));
		let i = dims.length - 1;
		while (i >= 0 && ++indexes[i] === dims[i][1].length) {
			indexes[i--] = 0;
		}
		if (i < 0) {
			return;
		}
	}
}

/**
 * Keep the profiles to whom the possibility shows: its condition asks for a minimum level
 * @param {[string, unknown[]][]} dims
 * @param {{level?: number} | null} condition condition of the possibility
 * @returns {[string, unknown[]][]}
 */
function restrictToCondition(dims, condition) {
	const minLevel = get(condition ?? {}, "level", null);
	return dims.map(([key, values]) => {
		if (key === "level" && minLevel !== null) {
			return [key, [...new Set([minLevel, ...values])].filter(level => level >= minLevel).sort(byNumber)];
		}
		return [key, values];
	});
}

/**
 * Coverage: every player profile must have at least one valid outcome of the possibility
 * @param {string} name possibility
 * @param {any[]} outs outcomes of the possibility
 * @param {Map<number, {rarity: number, tags: string[]}>} pets
 * @param {{places?: Record<string, {mapId: number, name: string, type: string}[]>, condition?: object | null, leftVariants?: string[]}} [possibilityContext] neighbours, choice condition and intro variants the event leaves
 * @returns {string | null} the error for the first uncovered profile
 */
export function checkCoverage(name, outs, pets, { places = {}, condition = null, leftVariants = [] } = {}) {
	const reqs = coverageRequirements(outs, places);
	if (outs.length === 0) {
		return null;
	}
	for (const profile of profilesOf(restrictToCondition(coverageDimensions(reqs, pets, leftVariants), condition))) {
		if (!reqs.some(r => isProfileCovered(r, profile, pets))) {
			return uncoveredProfileError(name, profile);
		}
	}
	return null;
}

/**
 * Dimensions of the most common player: karma 0 (karma is not in production yet), no pet, no class, cooking, badge,
 * enchantment or upgrade condition met, average money, full health and energy, coming from anywhere; only the level and fight stats vary
 * @param {object[]} reqs
 * @param {Map<number, {rarity: number, tags: string[]}>} pets
 * @returns {[string, unknown[]][]}
 */
function commonPlayerDimensions(reqs, pets) {
	const fixed = {
		karma: [0],
		health: [1000],
		money: [20_000],
		class: [0],
		pet: [null],
		cooking: [0],
		weaponLevel: [0],
		armorLevel: [0],
		energyPercent: [100],
		hasMaterials: [true],
		hasEnchantment: [false],
		hasWeaponTags: [false],
		hasBadges: [false],
		introVariant: [null],
		bedAvailable: [true],
		arrival: [null]
	};
	// The most common player carries no trace of another event
	return coverageDimensions(reqs, pets).map(([key, values]) => [key, fixed[key] ?? (key.startsWith(TRACE_DIMENSION) ? [null] : values)]);
}

/**
 * Monotony: the most common player must not always get the same outcome of a possibility
 * @param {string} name possibility
 * @param {[string, any][]} outs outcomes of the possibility, with their ids
 * @param {Map<number, {rarity: number, tags: string[]}>} pets
 * @param {object | null} [condition] condition of the possibility: the common player who sees it
 * @returns {string | null} the warning for the first common profile with a single valid outcome
 */
export function checkMonotony(name, outs, pets, condition = null) {
	const reqs = coverageRequirements(outs.map(([, x]) => x), {});
	for (const profile of profilesOf(restrictToCondition(commonPlayerDimensions(reqs, pets), condition))) {
		const valid = outs.filter((_, i) => isProfileCovered(reqs[i], profile, pets));
		if (valid.length === 1) {
			return `${name}: a karma 0 player without pet always gets the outcome ${valid[0][0]} (level=${profile.level} attack=${profile.attack} defense=${profile.defense} speed=${profile.speed}); add an outcome without condition`;
		}
	}
	return null;
}
