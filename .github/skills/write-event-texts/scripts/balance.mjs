/**
 * Balance of the events for the typical player profiles of the production (references/balance-data.json).
 *
 *   node .github/skills/write-event-texts/scripts/balance.mjs            report of every event, map and profile
 *   node .github/skills/write-event-texts/scripts/balance.mjs <id>...    detail of some events, profile by profile
 *
 * For each profile, each choice keeps the outcomes the profile can get (same rules as OutcomeRequirements.ts),
 * each outcome gets a score (health, time, money, items…), and the share of costly outcomes is compared to bounds.
 * The method, the score and the bounds are explained in references/balance.md.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	REPO_ROOT, listJsonFiles, readJson, writeFile
} from "./common.mjs";

const SKILL = join(REPO_ROOT, ".github", "skills", "write-event-texts");

/**
 * Score of an outcome, in points: 1 point is about 1 % of the player's health
 */
export const SCORE = {
	healthPercent: 1, // per percent of the player's maximum health
	minutes: -1 / 20, // per minute the player is blocked (1 h = -3, a wound with hurt = -15)
	coins: 1 / 25, // per coin (250 coins = 10)
	item: 10,
	pet: 10, // a pet given by the event
	gem: 5,
	token: 1,
	experience: 1 / 40,
	material: 2, // per material given (or taken, negative)
	energy: 1 / 50,
	scorePoints: 1 / 1000,
	petLove: 1,
	death: -100,
	fightEnergy: -3 // a fight uses energy, won or lost
};

// An outcome is costly under this score, rewarding above
export const COSTLY = -10;
export const REWARDING = 5;

/**
 * The bounds of the whole game, over the events a player meets on the maps he visits.
 * A single event may cross the hints below: what counts is that the game stays within these bounds.
 */
export const BOUNDS = {
	profileMax: 0.25, // a real profile pays at most 1 time out of 4
	profileMin: 0.08, // and at least 1 time out of 12: without any risk, the choices do not matter
	profileGap: 0.1, // the better profiles may pay a little less often, not much less: gap between the most and the least exposed
	inversion: 0.02, // a better profile (band and tier not lower) never pays clearly more often than a weaker one
	variantGap: 0.05, // a variant (no pet, tired, low karma…) pays at most this much more often, and gains at most this much less often, than its profile
	// High risk is fine when the reward makes up for it: on a map, the mean score of a profile stays within this many points
	// of its mean over all the maps (below: a black zone, above: a golden zone)
	zoneValue: 5,
	highRisk: 0.45, // a map where a profile pays this often is a high-risk zone: reported, and fine when balanced
	whiteZone: 0.05, // a map where a real profile almost never pays
	// The rewards, checked like the costs
	rewardMax: 0.4, // a profile gains at most 2 times out of 5: beyond, a reward no longer feels like one
	rewardMin: 0.12, // and at least 1 time out of 8
	rewardGap: 0.1, // between the real profile that gains the most and the one that gains the least
	// A better profile never gains clearly less often than a weaker one. Wider than for the costs: a healing weighs more
	// for a small health pool, so the beginners gain a little more often
	rewardInversion: 0.05,
	barrenZone: 0.05 // a map where a real profile almost never gains
};

/**
 * Hints for one event: they guide its writing, and an event may cross them while the game stays within the bounds
 */
export const EVENT_HINTS = {
	choice: 0.67, // a choice where 2 outcomes out of 3 cost the profile, unless the reward makes up for it
	prudentChoice: 0.34, // a prudent choice (pass, refuse, turn back…) costs at most 1 time out of 3
	event: 0.5, // over the choices players really make, unless the reward makes up for it
	safeChoice: 0.34, // at least one choice of the event costs at most 1 time out of 3
	profileGap: 0.5, // between the real profile that pays the most and the one that pays the least
	generousChoice: 0.67, // a choice that rewards 2 times out of 3, unless its risk balances it
	generousEvent: 0.5, // over the choices players really make, unless its risks balance it
	rewardGap: 0.5, // between the real profile that gains the most and the one that gains the least
	// Each real profile can gain something in at least one choice
	outcomes: 2 // a real profile with a single outcome in a choice always reads the same text
};

// Choices that keep away from the trouble: they must stay prudent
const PRUDENT_CHOICES = new Set([
	"skip", "goAway", "deny", "refuse", "leave", "ignore", "moveOn", "goBack", "turnAround", "stepAside", "dontHelp",
	"flee", "wait", "observe", "look", "prudent", "otherWay", "keepGoing"
]);

// Choices where the risk is the point (stealing, pushing, killing): only the event average judges them
const RISKY_CHOICE = /^(steal|push$|kill$|breakIn$|cheat$|corrupt$|crush$)/u;

/**
 * Durations of the effects, read from Lib/src/types/Effect.ts
 */
function effectDurations() {
	const source = readFileSync(join(REPO_ROOT, "Lib", "src", "types", "Effect.ts"), "utf8");
	return Object.fromEntries([...source.matchAll(/new Effect\("(\w+)", "[^"]*", (\d+)\)/gu)].map(([, id, minutes]) => [id, Number(minutes)]));
}

/**
 * Everything the analysis reads from the game data
 */
export function loadBalanceContext() {
	const materials = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "materials"))
		.map(path => [Number(path.match(/(\d+)\.json$/u)[1]), readJson(path)]));
	const events = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "events"))
		.map(path => [path.match(/(\d+)\.json$/u)[1], readJson(path)]));
	const maps = Object.fromEntries(listJsonFiles(join(REPO_ROOT, "Core", "resources", "mapLocations"))
		.map(path => [Number(path.match(/(\d+)\.json$/u)[1]), readJson(path)]));
	const lang = JSON.parse(readFileSync(join(REPO_ROOT, "Lang", "fr", "models.json"), "utf8"));
	return {
		data: JSON.parse(readFileSync(join(SKILL, "references", "balance-data.json"), "utf8")),
		reviewed: new Set(Object.keys(JSON.parse(readFileSync(join(SKILL, "reviewed.json"), "utf8")))),
		effects: effectDurations(),
		materials,
		events,
		maps,
		mapNames: Object.fromEntries(Object.entries(lang.map_locations).map(([id, map]) => [id, map.name]))
	};
}

const isRangeValid = (range, value) => !range || ((range.min ?? -Infinity) <= value && value <= (range.max ?? Infinity));

/**
 * Quantity of the profile's materials matching a filter (ids, type, rarity)
 */
function materialCount(profile, filter, materials) {
	return Object.entries(profile.materials)
		.filter(([id]) => {
			const material = materials[Number(id)];
			return material
				&& (!filter.ids || filter.ids.includes(Number(id)))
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
			&& (!requirement.types || requirement.types.includes(enchantment.type))
			&& (!requirement.kinds || requirement.kinds.includes(enchantment.kind))
			&& isRangeValid(requirement.level, enchantment.level);
	});
}

/**
 * Whether the pet requirements accept the profile's pet. A profile measured before ownsPet was recorded owns a pet
 * when one is available: a pet away on an expedition counts as none there.
 */
function isPetValid(req, pet, ownsPet = pet !== null) {
	if (req.hasPet !== undefined && ownsPet !== req.hasPet) {
		return false;
	}
	if (!isPetTypeValid(req, pet)) {
		return false;
	}
	if (!req.petRarity && !req.petTags) {
		return true;
	}
	return Boolean(pet) && isPetRarityAndTagValid(req, pet);
}

function isPetRarityAndTagValid(req, pet) {
	return isRangeValid(req.petRarity, pet.rarity) && (!req.petTags || req.petTags.some(tag => pet.tags.includes(tag)));
}

function isPetTypeValid(req, pet) {
	if (req.validPetTypeIds && !(pet && req.validPetTypeIds.includes(pet.typeId))) {
		return false;
	}
	if (req.excludedPetTypeIds && pet && req.excludedPetTypeIds.includes(pet.typeId)) {
		return false;
	}
	return true;
}

function isEquipmentValid(req, profile) {
	if (req.enchantment && !isEnchantmentValid(req.enchantment, profile)) {
		return false;
	}
	return !req.weaponTags || req.weaponTags.some(tag => profile.weapon.tags.includes(tag));
}

function areResourcesValid(req, profile, materials) {
	if (req.materials && !isRangeValid(req.materials.quantity ?? { min: 1 }, materialCount(profile, req.materials, materials))) {
		return false;
	}
	return !req.badges || req.badges.some(badge => profile.badges.includes(badge));
}

function areStatsValid(req, profile) {
	const ranges = [
		[req.level, profile.level], [req.health, profile.maxHealth], [req.karma, profile.karma], [req.defense, profile.defense],
		[req.attack, profile.attack], [req.speed, profile.speed], [req.money, profile.money], [req.cookingLevel, profile.cookingLevel],
		[req.weaponLevel, profile.weapon.level], [req.armorLevel, profile.armor.level], [req.energyPercent, profile.energyPercent]
	];
	return ranges.every(([range, value]) => isRangeValid(range, value))
		&& (!req.validClassIds || req.validClassIds.includes(profile.class));
}

function areRequirementsValid(req, profile, materials) {
	if (!areStatsValid(req, profile) || !isEquipmentValid(req, profile)) {
		return false;
	}
	// A balance profile carries no trace, of the event or of another one
	if (req.campaignCurrentMissionId !== undefined || req.introVariant !== undefined || req.traces !== undefined) {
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

/**
 * Minutes the outcome blocks the player: lostTime for occupied (and sleeping when set), the effect's own duration otherwise
 */
function blockedMinutes(outcome, effects) {
	if (!outcome.effect || outcome.effect === "none") {
		return 0;
	}
	if (outcome.effect === "occupied" || (outcome.effect === "sleeping" && outcome.lostTime > 0)) {
		return outcome.lostTime ?? 0;
	}
	return effects[outcome.effect] ?? 0;
}

function materialScore(result) {
	const consumed = result.consumeMaterials ? [result.consumeMaterials].flat().reduce((sum, filter) => sum + filter.quantity, 0) : 0;
	return SCORE.material * ((result.giveMaterials?.quantity ?? 0) - consumed);
}

/**
 * Score of what an outcome (or the result of a fight) gives and takes, for a profile
 */
function rewardScore(result, profile, effects) {
	const amount = key => result[key] ?? 0;
	return SCORE.healthPercent * 100 * amount("health") / profile.maxHealth
		+ SCORE.minutes * blockedMinutes(result, effects)
		+ SCORE.coins * amount("money")
		+ (result.randomItem ? SCORE.item : 0)
		+ (result.givePet || result.randomPet ? SCORE.pet : 0)
		+ SCORE.scorePoints * amount("bonusPoints")
		+ SCORE.gem * amount("gems")
		+ SCORE.token * amount("tokens")
		+ SCORE.experience * (amount("bonusExperience") + amount("experience"))
		+ materialScore(result)
		+ SCORE.energy * amount("energy")
		+ (profile.pet ? SCORE.petLove * amount("petLove") : 0)
		+ (result.oneshot ? SCORE.death : 0);
}

/**
 * Chance to win a fight against a monster of a given level: a rough logistic on the level gap
 */
export function winChance(profile, monsterLevel) {
	return 1 / (1 + Math.exp(-(profile.level - monsterLevel + 10) / 15));
}

/**
 * Score of an outcome for a profile: a fight counts its expected result
 */
export function outcomeScore(outcome, profile, effects) {
	const base = rewardScore(outcome, profile, effects);
	if (!outcome.fight) {
		return base;
	}
	const chance = winChance(profile, outcome.fight.level);
	return base + SCORE.fightEnergy
		+ chance * rewardScore(outcome.fight.won ?? {}, profile, effects)
		+ (1 - chance) * rewardScore(outcome.fight.lost ?? {}, profile, effects);
}

/**
 * The outcomes of a choice a profile can get, and how often they cost or reward it
 */
function choiceBalance(possibility, profile, context) {
	const scores = Object.entries(possibility.outcomes ?? {})
		.filter(([, outcome]) => isOutcomeValidForProfile(outcome, profile, context.materials))
		.map(([id, outcome]) => ({
			id, score: outcomeScore(outcome, profile, context.effects)
		}));
	const share = predicate => scores.length === 0 ? 0 : scores.filter(predicate).length / scores.length;
	return {
		outcomes: scores,
		costly: share(({ score }) => score <= COSTLY),
		rewarding: share(({ score }) => score >= REWARDING),
		mean: scores.length === 0 ? 0 : scores.reduce((sum, { score }) => sum + score, 0) / scores.length
	};
}

/**
 * Weight of each choice: the share of players who make it in production, an even share for a choice never logged
 */
function choiceWeights(eventId, names, shares) {
	const known = shares[eventId] ?? {};
	const loggedNames = names.filter(name => known[name] !== undefined);
	const fallback = loggedNames.length === 0 ? 1 : loggedNames.reduce((sum, name) => sum + known[name], 0) / loggedNames.length;
	const raw = Object.fromEntries(names.map(name => [name, known[name] ?? fallback]));
	const total = Object.values(raw).reduce((sum, value) => sum + value, 0) || 1;
	return Object.fromEntries(names.map(name => [name, raw[name] / total]));
}

/**
 * Balance of an event for a profile: each choice, then the event weighted by the choices players make
 */
export function eventBalance(eventId, event, profile, context) {
	const choices = Object.fromEntries(Object.entries(event.possibilities)
		.filter(([, possibility]) => (possibility.condition?.level ?? 0) <= profile.level)
		.map(([name, possibility]) => [name, choiceBalance(possibility, profile, context)]));
	const weights = choiceWeights(eventId, Object.keys(choices), context.data.choiceShares);
	const weighted = key => Object.entries(choices).reduce((sum, [name, choice]) => sum + weights[name] * choice[key], 0);
	const chosen = Object.entries(choices).filter(([name]) => name !== "end").map(([, choice]) => choice);
	return {
		choices,
		weights,
		costly: weighted("costly"),
		rewarding: weighted("rewarding"),
		mean: weighted("mean"),
		safest: chosen.length === 0 ? 0 : Math.min(...chosen.map(choice => choice.costly)),
		richest: chosen.length === 0 ? 0 : Math.max(...chosen.map(choice => choice.rewarding))
	};
}

const percent = value => `${Math.round(value * 100)} %`;
const signed = value => `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;

const globalMeansCache = new WeakMap();

/**
 * Mean score of each profile over all the maps: the reference that says whether a risk is made up for
 */
function globalMeans(context) {
	if (!globalMeansCache.has(context)) {
		globalMeansCache.set(context, Object.fromEntries(Object.entries(zoneBalance(context).profiles).map(([id, result]) => [id, result.mean])));
	}
	return globalMeansCache.get(context);
}

/**
 * A risk is made up for when the mean score does not fall clearly below the profile's mean over the game
 */
const isMadeUpFor = (mean, profile, context) => mean >= globalMeans(context)[profile.id] - BOUNDS.zoneValue;

/**
 * A reward is too easy when the mean score rises clearly above the profile's mean over the game
 */
const isOverRewarded = (mean, profile, context) => mean > globalMeans(context)[profile.id] + BOUNDS.zoneValue;

/**
 * Names a list of profiles: every profile, every real profile, or their ids
 */
function profileList(ids, context) {
	const all = context.data.profiles.map(profile => profile.id);
	const real = context.data.profiles.filter(profile => profile.weight > 0).map(profile => profile.id);
	if (ids.length === all.length) {
		return "every profile";
	}
	if (real.every(id => ids.includes(id))) {
		const variants = ids.filter(id => !real.includes(id));
		return `every real profile${variants.length > 0 ? ` and ${variants.join(", ")}` : ""}`;
	}
	return ids.join(", ");
}

const range = values => {
	const low = Math.min(...values);
	const high = Math.max(...values);
	return low === high ? percent(low) : `${percent(low)} to ${percent(high)}`;
};

function profileReporter(problems, profile) {
	return (key, message, value) => {
		if (!problems.has(key)) {
			problems.set(key, {
				message, profiles: [], values: []
			});
		}
		problems.get(key).profiles.push(profile.id);
		problems.get(key).values.push(value);
	};
}

function choiceCostHints(name, choice, { profile, context }, add) {
	if (PRUDENT_CHOICES.has(name) && choice.costly > EVENT_HINTS.prudentChoice) {
		add(`prudent ${name}`, `the prudent choice ${name} costs {values} of the time (at most ${percent(EVENT_HINTS.prudentChoice)})`, choice.costly);
		return;
	}
	if (name === "end" || RISKY_CHOICE.test(name)) {
		return;
	}
	if (choice.costly > EVENT_HINTS.choice && !isMadeUpFor(choice.mean, profile, context)) {
		add(`choice ${name}`, `${name} costs {values} of the time, and its reward does not make up for it (at most ${percent(EVENT_HINTS.choice)})`, choice.costly);
	}
}

function choiceHints(name, choice, scope, add) {
	const { profile, context } = scope;
	if (choice.outcomes.length === 0) {
		add(`empty ${name}`, `${name} has no outcome`, 0);
		return;
	}
	if (name !== "end" && profile.weight > 0 && choice.outcomes.length < EVENT_HINTS.outcomes) {
		add(`few ${name}`, `${name} offers only {count} outcomes (at least ${EVENT_HINTS.outcomes})`, choice.outcomes.length);
	}
	choiceCostHints(name, choice, scope, add);
	if (name !== "end" && choice.rewarding > EVENT_HINTS.generousChoice && isOverRewarded(choice.mean, profile, context)) {
		add(`generous ${name}`, `${name} rewards {values} of the time, and its risk does not balance it (at most ${percent(EVENT_HINTS.generousChoice)})`, choice.rewarding);
	}
}

function balanceHints(balance, profile, context, add) {
	if (balance.costly > EVENT_HINTS.event && !isMadeUpFor(balance.mean, profile, context)) {
		add("event", `the event costs {values} of the time over the choices players make, and its rewards do not make up for it (at most ${percent(EVENT_HINTS.event)})`, balance.costly);
	}
	if (balance.safest > EVENT_HINTS.safeChoice) {
		add("safe", `no safe choice: the safest costs {values} of the time (at most ${percent(EVENT_HINTS.safeChoice)})`, balance.safest);
	}
	if (balance.rewarding > EVENT_HINTS.generousEvent && isOverRewarded(balance.mean, profile, context)) {
		add("generous", `the event rewards {values} of the time over the choices players make, and its risks do not balance it (at most ${percent(EVENT_HINTS.generousEvent)})`, balance.rewarding);
	}
	if (profile.weight > 0 && balance.richest === 0) {
		add("no reward", "no choice can reward", 0);
	}
}

function profileGapHints(balances) {
	const flags = [];
	for (const [key, verb, bound] of [["costly", "pays", EVENT_HINTS.profileGap], ["rewarding", "gains", EVENT_HINTS.rewardGap]]) {
		const shares = balances.filter(([profile]) => profile.weight > 0).map(([profile, balance]) => [profile.id, balance[key]]);
		const [mostId, most] = shares.reduce((a, b) => (b[1] > a[1] ? b : a));
		const [leastId, least] = shares.reduce((a, b) => (b[1] < a[1] ? b : a));
		if (most - least > bound) {
			flags.push(`${mostId} ${verb} ${percent(most)} of the time, ${leastId} ${percent(least)}: a gap of ${percent(most - least)} between profiles (at most ${percent(bound)})`);
		}
	}
	return flags;
}

/**
 * The hints an event crosses: each problem once, with the profiles it hits
 * @returns {string[]}
 */
export function eventHints(eventId, event, context) {
	const problems = new Map();
	const balances = context.data.profiles.map(profile => [profile, eventBalance(eventId, event, profile, context)]);
	for (const [profile, balance] of balances) {
		const add = profileReporter(problems, profile);
		for (const [name, choice] of Object.entries(balance.choices)) {
			choiceHints(name, choice, { profile, context }, add);
		}
		balanceHints(balance, profile, context, add);
	}
	const flags = [...problems.values()].map(problem => `${problem.message
		.replace("{values}", range(problem.values))
		.replace("{count}", [...new Set(problem.values)].sort().join(" or "))}: ${profileList(problem.profiles, context)}`);
	return [...flags, ...profileGapHints(balances)];
}

/**
 * The events a player may meet on a map: tied to the map or to its attribute, not seasonal
 */
function eventsOfMap(mapId, context) {
	const map = context.maps[mapId];
	return Object.entries(context.events).filter(([, event]) => (event.triggers ?? []).some(trigger => !trigger.date
		&& (trigger.mapId ? trigger.mapId === mapId : Boolean(trigger.mapAttributes) && trigger.mapAttributes.includes(map?.attribute))));
}

/**
 * Balance of every visited map for every profile, and of every profile over all maps (weighted by the visits)
 */
export function zoneBalance(context) {
	const cache = new Map();
	const balanceOf = (eventId, profile) => {
		const key = `${eventId}/${profile.id}`;
		if (!cache.has(key)) {
			cache.set(key, eventBalance(eventId, context.events[eventId], profile, context));
		}
		return cache.get(key);
	};
	const zones = Object.entries(context.data.mapVisits)
		.map(([mapId, visits]) => ({
			mapId: Number(mapId), visits, events: eventsOfMap(Number(mapId), context).map(([id]) => id)
		}))
		// A map with a single event is a story spot (the island, the castle): only ordinary maps are compared
		.filter(zone => zone.events.length >= 2)
		.map(zone => ({
			...zone,
			profiles: Object.fromEntries(context.data.profiles.map(profile => {
				const balances = zone.events.map(id => balanceOf(id, profile));
				const mean = key => balances.reduce((sum, balance) => sum + balance[key], 0) / balances.length;
				return [profile.id, {
					costly: mean("costly"), rewarding: mean("rewarding"), mean: mean("mean")
				}];
			}))
		}));
	const totalVisits = zones.reduce((sum, zone) => sum + zone.visits, 0);
	const profiles = Object.fromEntries(context.data.profiles.map(profile => {
		const mean = key => zones.reduce((sum, zone) => sum + zone.visits * zone.profiles[profile.id][key], 0) / totalVisits;
		return [profile.id, {
			costly: mean("costly"), rewarding: mean("rewarding"), mean: mean("mean")
		}];
	}));
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	const totalWeight = real.reduce((sum, profile) => sum + profile.weight, 0);
	const weighted = key => real.reduce((sum, profile) => sum + profile.weight * profiles[profile.id][key], 0) / totalWeight;
	const population = {
		costly: weighted("costly"), rewarding: weighted("rewarding")
	};
	return {
		zones, profiles, population
	};
}

// The costs and the rewards go through the same checks; "worse" says how much worse a share is than a reference
const SHARE_KINDS = {
	costly: {
		verb: "pays",
		bounds: ["profileMax", "profileMin", "profileGap", "inversion"],
		inverted: "pays more often",
		variant: `at most ${percent(BOUNDS.variantGap)} more`,
		worse: (share, reference) => share - reference
	},
	rewarding: {
		verb: "gains",
		bounds: ["rewardMax", "rewardMin", "rewardGap", "rewardInversion"],
		inverted: "gains less often",
		variant: `at most ${percent(BOUNDS.variantGap)} less`,
		worse: (share, reference) => reference - share
	}
};

function checkProfileShares(zoneResult, context, real, check) {
	const isBetter = (better, weaker) => better !== weaker && better.rank.band >= weaker.rank.band && better.rank.tier >= weaker.rank.tier;
	for (const [key, kind] of Object.entries(SHARE_KINDS)) {
		const share = id => zoneResult.profiles[id][key];
		const most = real.reduce((a, b) => (share(b.id) > share(a.id) ? b : a));
		const least = real.reduce((a, b) => (share(b.id) < share(a.id) ? b : a));
		const [max, min, gap, inversion] = kind.bounds.map(name => BOUNDS[name]);
		const over = context.data.profiles.filter(profile => share(profile.id) > max);
		check(kind.bounds[0], over.length === 0, over.length === 0
			? `the profile that ${kind.verb} most often, ${most.id}, ${kind.verb} ${percent(share(most.id))} of the time (at most ${percent(max)})`
			: `${over.map(profile => `${profile.id} ${percent(share(profile.id))}`).join(", ")} ${kind.verb} more than ${percent(max)} of the time`);
		check(kind.bounds[1], share(least.id) >= min,
			`the profile that ${kind.verb} least often, ${least.id}, ${kind.verb} ${percent(share(least.id))} of the time (at least ${percent(min)})`);
		check(kind.bounds[2], share(most.id) - share(least.id) <= gap,
			`${most.id} ${kind.verb} ${percent(share(most.id))}, ${least.id} ${percent(share(least.id))}: a gap of ${percent(share(most.id) - share(least.id))} (at most ${percent(gap)})`);
		const inversions = real.flatMap(weaker => real
			.filter(better => isBetter(better, weaker) && kind.worse(share(better.id), share(weaker.id)) > inversion)
			.map(better => `${better.id} ${percent(share(better.id))} against ${weaker.id} ${percent(share(weaker.id))}`));
		check(kind.bounds[3], inversions.length === 0, inversions.length === 0
			? `no better profile ${kind.inverted} than a weaker one (by more than ${percent(inversion)})`
			: `better profiles that ${kind.inverted} than weaker ones (by more than ${percent(inversion)}): ${inversions.join(", ")}`);
		const variants = context.data.profiles.filter(profile => profile.base);
		const outliers = variants.filter(variant => kind.worse(share(variant.id), share(variant.base)) > BOUNDS.variantGap);
		check(`variants ${key}`, outliers.length === 0, `variants: ${(outliers.length === 0 ? variants : outliers)
			.map(variant => `${variant.id} ${percent(share(variant.id))}`).join(", ")}, against ${percent(share(variants[0]?.base ?? most.id))} for ${variants[0]?.base} (${kind.variant})`);
	}
}

function checkNetRewards(zoneResult, real, check) {
	const losing = real.filter(profile => zoneResult.profiles[profile.id].rewarding < zoneResult.profiles[profile.id].costly);
	check("rewarding", losing.length === 0, losing.length === 0
		? "every real profile gains at least as often as it pays"
		: `${losing.map(profile => `${profile.id} gains ${percent(zoneResult.profiles[profile.id].rewarding)} and pays ${percent(zoneResult.profiles[profile.id].costly)}`).join(", ")}`);
}

function checkZones(zoneResult, context, real, check) {
	for (const zone of zoneResult.zones) {
		const name = `${context.mapNames[zone.mapId] ?? zone.mapId} (${zone.mapId}, events ${zone.events.join(", ")})`;
		const gap = profile => zone.profiles[profile.id].mean - zoneResult.profiles[profile.id].mean;
		const detail = profiles => profiles.map(profile => `${profile.id} pays ${percent(zone.profiles[profile.id].costly)}, gains ${percent(zone.profiles[profile.id].rewarding)}, ${signed(gap(profile))}`).join("; ");
		const black = context.data.profiles.filter(profile => gap(profile) < -BOUNDS.zoneValue);
		const golden = real.filter(profile => gap(profile) > BOUNDS.zoneValue);
		const white = real.filter(profile => zone.profiles[profile.id].costly < BOUNDS.whiteZone).map(profile => profile.id);
		const barren = real.filter(profile => zone.profiles[profile.id].rewarding < BOUNDS.barrenZone).map(profile => profile.id);
		if (black.length > 0) {
			check(`black ${zone.mapId}`, false, `black zone ${name}: the rewards do not make up for the risk, more than ${BOUNDS.zoneValue} points per event below the profile's mean: ${detail(black)}`);
		}
		if (golden.length > 0) {
			check(`golden ${zone.mapId}`, false, `golden zone ${name}: the rewards far outweigh the risk, more than ${BOUNDS.zoneValue} points per event above the profile's mean: ${detail(golden)}`);
		}
		if (white.length > 0) {
			check(`white ${zone.mapId}`, false, `white zone ${name}: costs less than ${percent(BOUNDS.whiteZone)} of the time to ${profileList(white, context)}`);
		}
		if (barren.length > 0) {
			check(`barren ${zone.mapId}`, false, `barren zone ${name}: gains less than ${percent(BOUNDS.barrenZone)} of the time for ${profileList(barren, context)}`);
		}
	}
}

/**
 * Every global bound, crossed or not
 * @returns {{bound: string, ok: boolean, detail: string}[]}
 */
export function globalChecks(zoneResult, context) {
	const checks = [];
	const check = (bound, ok, detail) => checks.push({
		bound, ok, detail
	});
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	checkProfileShares(zoneResult, context, real, check);
	checkNetRewards(zoneResult, real, check);
	checkZones(zoneResult, context, real, check);
	return checks;
}

/**
 * What each event weighs on a profile: an event weighs the visits of its maps, split with the other events there.
 * For the costs, the share of the profile's costly rate it brings; for the rewards, what it holds back compared to the profile's rate
 * @returns {{eventId: string, share: number}[]} sorted from the heaviest
 */
export function contributions(zoneResult, profile, context, key = "costly") {
	const totalVisits = zoneResult.zones.reduce((sum, zone) => sum + zone.visits, 0);
	const shares = new Map();
	for (const zone of zoneResult.zones) {
		for (const eventId of zone.events) {
			const value = eventBalance(eventId, context.events[eventId], profile, context)[key];
			const weight = key === "costly" ? value : Math.max(0, zoneResult.profiles[profile.id].rewarding - value);
			shares.set(eventId, (shares.get(eventId) ?? 0) + zone.visits / totalVisits / zone.events.length * weight);
		}
	}
	return [...shares].map(([eventId, share]) => ({
		eventId, share
	})).sort((a, b) => b.share - a.share);
}

/**
 * How a new version of an event moves the global figures and bounds
 * @returns {string[]}
 */
export function globalImpact(eventId, event, context) {
	const before = zoneBalance(context);
	const after = zoneBalance({
		...context, events: {
			...context.events, [eventId]: event
		}
	});
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	const shift = (a, b) => `${percent(a)}${Math.round(a * 100) === Math.round(b * 100) ? "" : ` -> ${percent(b)}`}`;
	const figures = (label, was, is) => `${label} pays ${shift(was.costly, is.costly)}, gains ${shift(was.rewarding, is.rewarding)}`;
	const lines = [[
		figures("population", before.population, after.population),
		...[real[0], real[real.length - 1]].map(profile => figures(profile.id, before.profiles[profile.id], after.profiles[profile.id]))
	].join("; ")];
	const crossed = result => new Map(globalChecks(result, context).filter(item => !item.ok).map(item => [item.bound, item.detail]));
	const [was, is] = [crossed(before), crossed(after)];
	// A map bound moves with the profile's mean over the game: only the maps of the event are detailed
	const mapOf = bound => (/^(black|golden|white|barren) /u.test(bound) ? after.zones.find(zone => zone.mapId === Number(bound.split(" ")[1])) : null);
	const isOwn = bound => !mapOf(bound) || mapOf(bound).events.includes(eventId);
	return [...lines, ...boundChanges(was, is, isOwn)];
}

function boundChanges(was, is, isOwn) {
	const lines = [];
	const removedBounds = [...was.keys()].filter(bound => !is.has(bound));
	let others = -removedBounds.filter(bound => !isOwn(bound)).length;
	for (const [bound, detail] of is) {
		if (!isOwn(bound)) {
			others += was.has(bound) ? 0 : 1;
		}
		else if (!was.has(bound)) {
			lines.push(`crosses: ${detail}`);
		}
		else if (was.get(bound) !== detail) {
			lines.push(`still crosses: ${detail}`);
		}
	}
	for (const bound of removedBounds.filter(isOwn)) {
		lines.push(`no longer crosses: ${was.get(bound)}`);
	}
	if (others !== 0) {
		lines.push(otherMapChanges(others));
	}
	return lines;
}

function otherMapChanges(others) {
	return `${others > 0 ? "+" : ""}${others} map bound${Math.abs(others) > 1 ? "s" : ""} elsewhere, because the profiles' means over the game move`;
}

const pair = result => `${Math.round(result.costly * 100)}/${Math.round(result.rewarding * 100)}`;

/**
 * Detail of an event: for each profile, the costly share of each choice
 */
function eventDetail(eventId, context) {
	const event = context.events[eventId];
	const names = Object.keys(event.possibilities);
	const lines = [`## Event ${eventId}${context.reviewed.has(eventId) ? " (relu)" : ""}`, "", `Costly share / rewarding share (%) per choice, and the number of outcomes; event = weighted by the choices players make; mean = mean score.`, ""];
	lines.push(`| profile | ${names.join(" | ")} | event | mean |`, `|---|${names.map(() => "---:").join("|")}|---:|---:|`);
	for (const profile of context.data.profiles) {
		const balance = eventBalance(eventId, event, profile, context);
		const choiceCells = names.map(name => {
			const choice = balance.choices[name];
			return choice ? `${pair(choice)} (${choice.outcomes.length})` : "—";
		});
		lines.push(`| ${profile.id} | ${choiceCells.join(" | ")} | ${pair(balance)} | ${balance.mean.toFixed(1)} |`);
	}
	const flags = eventHints(eventId, event, context);
	lines.push("", flags.length === 0 ? "No hint crossed." : flags.map(flag => `- ${flag}`).join("\n"), "");
	return lines.join("\n");
}

/**
 * Where to act: the unreviewed events that weigh most on the exposed profiles, and the maps outside the bounds
 */
function guidance(zoneResult, context) {
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	const exposed = [...real].sort((a, b) => zoneResult.profiles[b.id].costly - zoneResult.profiles[a.id].costly).slice(0, 3);
	const leastRewarded = [...real].sort((a, b) => zoneResult.profiles[a.id].rewarding - zoneResult.profiles[b.id].rewarding).slice(0, 3);
	const heaviest = (profile, key) => contributions(zoneResult, profile, context, key)
		.filter(({ eventId, share }) => !context.reviewed.has(eventId) && share > 0)
		.slice(0, 5)
		.map(({ eventId, share }) => `${eventId} (${(share * 100).toFixed(1)} pts)`)
		.join(", ");
	const lines = [
		...exposed.map(profile => `- ${profile.id} pays ${percent(zoneResult.profiles[profile.id].costly)} of the time: the unreviewed events that weigh most are ${heaviest(profile, "costly")}`),
		...leastRewarded.map(profile => `- ${profile.id} gains ${percent(zoneResult.profiles[profile.id].rewarding)} of the time: the unreviewed events that hold its rewards back most are ${heaviest(profile, "rewarding")}`)
	];
	const remedies = {
		black: "a reward or a safe way out",
		golden: "a risk",
		white: "a risk",
		barren: "a reward"
	};
	for (const item of globalChecks(zoneResult, context).filter(check => /^(black|golden|white|barren) /u.test(check.bound))) {
		const [kind, mapId] = item.bound.split(" ");
		const zone = zoneResult.zones.find(candidate => candidate.mapId === Number(mapId));
		const open = zone.events.filter(eventId => !context.reviewed.has(eventId));
		lines.push(`- ${context.mapNames[zone.mapId] ?? zone.mapId} (${kind}): ${open.length > 0 ? `add ${remedies[kind]} to ${open.join(", ")}` : "every event is reviewed"}, or a new event there`);
	}
	return lines;
}

/**
 * Full report: the global bounds first, then the maps, then the hints of each event
 */
function fullReport(context) {
	const zoneResult = zoneBalance(context);
	const checks = globalChecks(zoneResult, context);
	const lines = [
		"# Balance of the events",
		"",
		`Profiles measured on ${context.data.players} regular players on ${context.data.measuredAt}. Costly outcome: score <= ${COSTLY}, rewarding: score >= ${REWARDING}. Method and bounds: references/balance.md.`,
		"",
		"## Global bounds",
		"",
		...checks.map(item => `- ${item.ok ? "ok" : "CROSSED"}: ${item.detail}`),
		"",
		"## Profiles over all the maps (weighted by the visits)",
		"",
		"| profile | weight | costly | rewarding | mean score |",
		"|---|---:|---:|---:|---:|"
	];
	for (const profile of context.data.profiles) {
		const result = zoneResult.profiles[profile.id];
		lines.push(`| ${profile.label} | ${percent(profile.weight)} | ${percent(result.costly)} | ${percent(result.rewarding)} | ${result.mean.toFixed(1)} |`);
	}
	lines.push("", `Population (real profiles, weighted): pays ${percent(zoneResult.population.costly)} of the time, gains ${percent(zoneResult.population.rewarding)}.`, "", "## Where to act", "", ...guidance(zoneResult, context));
	lines.push("", "## High-risk zones", "", `Maps where a profile pays more than ${percent(BOUNDS.highRisk)} of the time: fine as long as the rewards make up for it.`, "");
	const highRisk = zoneResult.zones.flatMap(zone => context.data.profiles
		.filter(profile => zone.profiles[profile.id].costly > BOUNDS.highRisk)
		.map(profile => {
			const gap = zone.profiles[profile.id].mean - zoneResult.profiles[profile.id].mean;
			return `- ${context.mapNames[zone.mapId] ?? zone.mapId}, ${profile.id}: pays ${percent(zone.profiles[profile.id].costly)}, gains ${percent(zone.profiles[profile.id].rewarding)}, ${signed(gap)} points against its mean (${Math.abs(gap) <= BOUNDS.zoneValue ? "balanced" : "unbalanced"})`;
		}));
	lines.push(...(highRisk.length > 0 ? highRisk : ["None for now."]));
	lines.push("", "## Maps", "", "Costly share / rewarding share (%) per profile.", "");
	const ids = context.data.profiles.map(profile => profile.id);
	lines.push(`| map | visits | ${ids.join(" | ")} |`, `|---|---:|${ids.map(() => "---:").join("|")}|`);
	for (const zone of [...zoneResult.zones].sort((a, b) => b.visits - a.visits)) {
		lines.push(`| ${context.mapNames[zone.mapId] ?? zone.mapId} (${zone.events.join(", ")}) | ${zone.visits} | ${ids.map(id => pair(zone.profiles[id])).join(" | ")} |`);
	}
	lines.push("", "## Hints per event", "", "An event may cross them: they show where it stands, the global bounds decide.", "");
	for (const eventId of Object.keys(context.events).sort((a, b) => Number(a) - Number(b))) {
		const hints = eventHints(eventId, context.events[eventId], context);
		if (hints.length > 0) {
			lines.push(`### Event ${eventId}${context.reviewed.has(eventId) ? " (relu, immuable)" : ""}`, "", ...hints.map(hint => `- ${hint}`), "");
		}
	}
	return {
		text: lines.join("\n"), zoneResult, checks
	};
}

function main() {
	const context = loadBalanceContext();
	const ids = process.argv.slice(2).filter(arg => /^\d+$/u.test(arg));
	if (ids.length > 0) {
		console.log(ids.map(id => eventDetail(id, context)).join("\n"));
		return;
	}
	const { text, zoneResult, checks } = fullReport(context);
	const output = join(REPO_ROOT, ".event-rewrites", "balance", "report.md");
	writeFile(output, `${text}\n`);
	console.log(`Population: ${percent(zoneResult.population.costly)} of the outcomes cost the player, ${percent(zoneResult.population.rewarding)} reward him.`);
	for (const profile of context.data.profiles) {
		const result = zoneResult.profiles[profile.id];
		console.log(`  ${profile.id.padEnd(22)} costly ${percent(result.costly).padStart(5)}  rewarding ${percent(result.rewarding).padStart(5)}  mean ${result.mean.toFixed(1)}`);
	}
	const crossed = checks.filter(item => !item.ok);
	console.log(crossed.length === 0 ? "Every global bound is respected." : ["Global bounds crossed:", ...crossed.map(item => `  ${item.detail}`)].join("\n"));
	console.log(`Report: ${output}`);
}

if (process.argv[1]?.endsWith("balance.mjs")) {
	main();
}
