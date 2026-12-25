import { entriesOf } from "./common.mjs";
import { get, getOrEmpty } from "./python.mjs";

/** @typedef {import("./texts.mjs").Report} Report */

/**
 * Words naming a person: an outcome where the player deals with someone almost always changes the karma
 */
const PERSON = /\b(marchande?s?|gardes?|aubergiste|forgeron|pêcheu(?:r|se)s?|voyageu(?:r|se)s?|inconnue?s?|hommes?|femmes?|enfants?|villageois(?:es?)?|paysan(?:ne)?s?|brigands?|bandits?|capitaine|ermite|vieillard|vieille|duc|princesse|chevaliers?|soldats?|moine|sorcière|mendiant|vagabond|charretier|berger|bergère|bûcheron|chasseurs?|pirates?|équipage|marins?|courtier|(?<!en )passants?|habitants|propriétaires?|cuisinier|clients?|noble|seigneur|sergent|mercenaires?|complices?|gamins?|ivrogne|musicien|barde|spectateurs?|comédiens?|fermiers?|fermière|guérisseu(?:r|se)|alchimiste|messager|pèlerins?|caravaniers?|nomades?|tavernier|serveuse|apprenti|écuyer)\b/iu;

/**
 * Outcomes whose text names a person but whose data leaves the karma unchanged
 * @param {Report} report
 * @param {object} dp data possibilities
 * @param {object} tp text possibilities
 */
export function checkKarmaOfPeople(report, dp, tp) {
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
export function checkSameSpeciesPets(report, dp, tp, pets) {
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
export function checkScentFinds(report, dp, tp) {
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
