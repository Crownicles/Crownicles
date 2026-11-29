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
	variantGap: 0.05, // a variant (no pet, tired, low karma…) pays at most this much more often than the profile it comes from
	blackZone: 0.45, // a map where a profile pays more often than this
	whiteZone: 0.05 // a map where a real profile almost never pays
};

/**
 * Hints for one event: they guide its writing, and an event may cross them while the game stays within the bounds
 */
export const EVENT_HINTS = {
	choice: 0.67, // a choice where 2 outcomes out of 3 cost the profile
	prudentChoice: 0.34, // a prudent choice (pass, refuse, turn back…) costs at most 1 time out of 3
	event: 0.5, // over the choices players really make
	safeChoice: 0.34, // at least one choice of the event costs at most 1 time out of 3
	profileGap: 0.5, // between the real profile that pays the most and the one that pays the least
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

function isPetValid(req, pet) {
	if (req.validPetTypeIds && !(pet && req.validPetTypeIds.includes(pet.typeId))) {
		return false;
	}
	if (req.excludedPetTypeIds && pet && req.excludedPetTypeIds.includes(pet.typeId)) {
		return false;
	}
	if (req.petRarity || req.petTags) {
		return Boolean(pet) && isRangeValid(req.petRarity, pet.rarity) && (!req.petTags || req.petTags.some(tag => pet.tags.includes(tag)));
	}
	return true;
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
	const req = outcome.requirements;
	if (!req) {
		return true;
	}
	const ranges = [
		[req.level, profile.level], [req.health, profile.maxHealth], [req.karma, profile.karma], [req.defense, profile.defense],
		[req.attack, profile.attack], [req.speed, profile.speed], [req.money, profile.money], [req.cookingLevel, profile.cookingLevel],
		[req.weaponLevel, profile.weapon.level], [req.armorLevel, profile.armor.level], [req.energyPercent, profile.energyPercent]
	];
	return ranges.every(([range, value]) => isRangeValid(range, value))
		&& (!req.validClassIds || req.validClassIds.includes(profile.class))
		&& (!req.enchantment || isEnchantmentValid(req.enchantment, profile))
		&& (!req.weaponTags || req.weaponTags.some(tag => profile.weapon.tags.includes(tag)))
		&& req.campaignCurrentMissionId === undefined
		&& isPetValid(req, profile.pet)
		&& (!req.materials || isRangeValid(req.materials.quantity ?? { min: 1 }, materialCount(profile, req.materials, materials)))
		&& (!req.badges || req.badges.some(badge => profile.badges.includes(badge)));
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

/**
 * Score of what an outcome (or the result of a fight) gives and takes, for a profile
 */
function rewardScore(result, profile, effects) {
	const consumed = result.consumeMaterials ? [result.consumeMaterials].flat().reduce((sum, filter) => sum + filter.quantity, 0) : 0;
	return SCORE.healthPercent * 100 * (result.health ?? 0) / profile.maxHealth
		+ SCORE.minutes * blockedMinutes(result, effects)
		+ SCORE.coins * (result.money ?? 0)
		+ (result.randomItem ? SCORE.item : 0)
		+ (result.givePet || result.randomPet ? SCORE.pet : 0)
		+ SCORE.scorePoints * (result.bonusPoints ?? 0)
		+ SCORE.gem * (result.gems ?? 0)
		+ SCORE.token * (result.tokens ?? 0)
		+ SCORE.experience * ((result.bonusExperience ?? 0) + (result.experience ?? 0))
		+ SCORE.material * ((result.giveMaterials?.quantity ?? 0) - consumed)
		+ SCORE.energy * (result.energy ?? 0)
		+ (profile.pet ? SCORE.petLove * (result.petLove ?? 0) : 0)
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
	const chosen = Object.entries(choices).filter(([name]) => name !== "end").map(([, choice]) => choice.costly);
	return {
		choices,
		weights,
		costly: weighted("costly"),
		rewarding: weighted("rewarding"),
		mean: weighted("mean"),
		safest: chosen.length === 0 ? 0 : Math.min(...chosen)
	};
}

const percent = value => `${Math.round(value * 100)} %`;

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

/**
 * The hints an event crosses: each problem once, with the profiles it hits
 * @returns {string[]}
 */
export function eventHints(eventId, event, context) {
	const problems = new Map();
	const add = (key, message, profile, value) => {
		if (!problems.has(key)) {
			problems.set(key, {
				message, profiles: [], values: []
			});
		}
		problems.get(key).profiles.push(profile.id);
		problems.get(key).values.push(value);
	};
	const balances = context.data.profiles.map(profile => [profile, eventBalance(eventId, event, profile, context)]);
	for (const [profile, balance] of balances) {
		for (const [name, choice] of Object.entries(balance.choices)) {
			if (choice.outcomes.length === 0) {
				add(`empty ${name}`, `${name} has no outcome`, profile, 0);
				continue;
			}
			if (name !== "end" && profile.weight > 0 && choice.outcomes.length < EVENT_HINTS.outcomes) {
				add(`few ${name}`, `${name} offers only {count} outcomes (at least ${EVENT_HINTS.outcomes})`, profile, choice.outcomes.length);
			}
			if (PRUDENT_CHOICES.has(name) && choice.costly > EVENT_HINTS.prudentChoice) {
				add(`prudent ${name}`, `the prudent choice ${name} costs {values} of the time (at most ${percent(EVENT_HINTS.prudentChoice)})`, profile, choice.costly);
			}
			else if (name !== "end" && !RISKY_CHOICE.test(name) && choice.costly > EVENT_HINTS.choice) {
				add(`choice ${name}`, `${name} costs {values} of the time (at most ${percent(EVENT_HINTS.choice)})`, profile, choice.costly);
			}
		}
		if (balance.costly > EVENT_HINTS.event) {
			add("event", `the event costs {values} of the time over the choices players make (at most ${percent(EVENT_HINTS.event)})`, profile, balance.costly);
		}
		if (balance.safest > EVENT_HINTS.safeChoice) {
			add("safe", `no safe choice: the safest costs {values} of the time (at most ${percent(EVENT_HINTS.safeChoice)})`, profile, balance.safest);
		}
	}
	const flags = [...problems.values()].map(problem => `${problem.message
		.replace("{values}", range(problem.values))
		.replace("{count}", [...new Set(problem.values)].sort().join(" or "))}: ${profileList(problem.profiles, context)}`);
	const realCosts = balances.filter(([profile]) => profile.weight > 0).map(([profile, balance]) => [profile.id, balance.costly]);
	const [mostId, most] = realCosts.reduce((a, b) => (b[1] > a[1] ? b : a));
	const [leastId, least] = realCosts.reduce((a, b) => (b[1] < a[1] ? b : a));
	if (most - least > EVENT_HINTS.profileGap) {
		flags.push(`${mostId} pays ${percent(most)} of the time, ${leastId} ${percent(least)}: a gap of ${percent(most - least)} between profiles (at most ${percent(EVENT_HINTS.profileGap)})`);
	}
	return flags;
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
	const population = real.reduce((sum, profile) => sum + profile.weight * profiles[profile.id].costly, 0)
		/ real.reduce((sum, profile) => sum + profile.weight, 0);
	return {
		zones, profiles, population
	};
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
	const costly = id => zoneResult.profiles[id].costly;
	const real = context.data.profiles.filter(profile => profile.weight > 0);
	const most = real.reduce((a, b) => (costly(b.id) > costly(a.id) ? b : a));
	const least = real.reduce((a, b) => (costly(b.id) < costly(a.id) ? b : a));
	const over = context.data.profiles.filter(profile => costly(profile.id) > BOUNDS.profileMax);
	check("profileMax", over.length === 0, over.length === 0
		? `the most exposed profile, ${most.id}, pays ${percent(costly(most.id))} of the time (at most ${percent(BOUNDS.profileMax)})`
		: `${over.map(profile => `${profile.id} ${percent(costly(profile.id))}`).join(", ")} pay more than ${percent(BOUNDS.profileMax)} of the time`);
	check("profileMin", costly(least.id) >= BOUNDS.profileMin,
		`the least exposed profile, ${least.id}, pays ${percent(costly(least.id))} of the time (at least ${percent(BOUNDS.profileMin)})`);
	check("profileGap", costly(most.id) - costly(least.id) <= BOUNDS.profileGap,
		`${most.id} pays ${percent(costly(most.id))}, ${least.id} ${percent(costly(least.id))}: a gap of ${percent(costly(most.id) - costly(least.id))} (at most ${percent(BOUNDS.profileGap)})`);
	const isBetter = (better, weaker) => better !== weaker && better.rank.band >= weaker.rank.band && better.rank.tier >= weaker.rank.tier;
	const inversions = real.flatMap(weaker => real
		.filter(better => isBetter(better, weaker) && costly(better.id) > costly(weaker.id) + BOUNDS.inversion)
		.map(better => `${better.id} ${percent(costly(better.id))} > ${weaker.id} ${percent(costly(weaker.id))}`));
	check("inversion", inversions.length === 0, inversions.length === 0
		? "no better profile pays more often than a weaker one"
		: `better profiles that pay more often than weaker ones (by more than ${percent(BOUNDS.inversion)}): ${inversions.join(", ")}`);
	const losing = real.filter(profile => zoneResult.profiles[profile.id].rewarding < costly(profile.id));
	check("rewarding", losing.length === 0, losing.length === 0
		? "every real profile gains at least as often as it pays"
		: `${losing.map(profile => `${profile.id} gains ${percent(zoneResult.profiles[profile.id].rewarding)} and pays ${percent(costly(profile.id))}`).join(", ")}`);
	const variants = context.data.profiles.filter(profile => profile.base);
	const outliers = variants.filter(variant => costly(variant.id) - costly(variant.base) > BOUNDS.variantGap);
	check("variants", outliers.length === 0, `${(outliers.length === 0 ? variants : outliers)
		.map(variant => `${variant.id} ${percent(costly(variant.id))}`).join(", ")}, against ${percent(costly(variants[0]?.base ?? most.id))} for ${variants[0]?.base} (at most ${percent(BOUNDS.variantGap)} more)`);
	for (const zone of zoneResult.zones) {
		const name = `${context.mapNames[zone.mapId] ?? zone.mapId} (${zone.mapId}, events ${zone.events.join(", ")})`;
		const black = context.data.profiles.filter(profile => zone.profiles[profile.id].costly > BOUNDS.blackZone).map(profile => profile.id);
		const white = real.filter(profile => zone.profiles[profile.id].costly < BOUNDS.whiteZone).map(profile => profile.id);
		if (black.length > 0) {
			check(`black ${zone.mapId}`, false, `black zone ${name}: costs more than ${percent(BOUNDS.blackZone)} of the time to ${profileList(black, context)}`);
		}
		if (white.length > 0) {
			check(`white ${zone.mapId}`, false, `white zone ${name}: costs less than ${percent(BOUNDS.whiteZone)} of the time to ${profileList(white, context)}`);
		}
	}
	return checks;
}

/**
 * Share of a profile's global costly rate that each event brings: an event weighs the visits of its maps, split with the other events there
 * @returns {{eventId: string, share: number}[]} sorted from the heaviest
 */
export function contributions(zoneResult, profile, context) {
	const totalVisits = zoneResult.zones.reduce((sum, zone) => sum + zone.visits, 0);
	const shares = new Map();
	for (const zone of zoneResult.zones) {
		for (const eventId of zone.events) {
			const costly = eventBalance(eventId, context.events[eventId], profile, context).costly;
			shares.set(eventId, (shares.get(eventId) ?? 0) + zone.visits / totalVisits / zone.events.length * costly);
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
	const shift = (label, a, b) => `${label} ${percent(a)}${Math.round(a * 100) === Math.round(b * 100) ? "" : ` -> ${percent(b)}`}`;
	const lines = [[
		shift("population", before.population, after.population),
		...[real[0], real[real.length - 1]].map(profile => shift(profile.id, before.profiles[profile.id].costly, after.profiles[profile.id].costly))
	].join(", ")];
	const crossed = result => new Map(globalChecks(result, context).filter(item => !item.ok).map(item => [item.bound, item.detail]));
	const [was, is] = [crossed(before), crossed(after)];
	for (const [bound, detail] of is) {
		if (!was.has(bound) || was.get(bound) !== detail) {
			lines.push(`crosses: ${detail}`);
		}
	}
	for (const [bound, detail] of was) {
		if (!is.has(bound)) {
			lines.push(`no longer crosses: ${detail}`);
		}
	}
	return lines;
}

const cell = value => String(Math.round(value * 100)).padStart(3);

/**
 * Detail of an event: for each profile, the costly share of each choice
 */
function eventDetail(eventId, context) {
	const event = context.events[eventId];
	const names = Object.keys(event.possibilities);
	const lines = [`## Event ${eventId}${context.reviewed.has(eventId) ? " (relu)" : ""}`, "", `Costly share (%) per choice; event = weighted by the choices players make; mean = mean score.`, ""];
	lines.push(`| profile | ${names.join(" | ")} | event | mean |`, `|---|${names.map(() => "---:").join("|")}|---:|---:|`);
	for (const profile of context.data.profiles) {
		const balance = eventBalance(eventId, event, profile, context);
		const choiceCells = names.map(name => {
			const choice = balance.choices[name];
			return choice ? `${cell(choice.costly)} (${choice.outcomes.length})` : "—";
		});
		lines.push(`| ${profile.id} | ${choiceCells.join(" | ")} | ${cell(balance.costly)} | ${balance.mean.toFixed(1)} |`);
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
	const lines = [];
	for (const profile of exposed) {
		const heaviest = contributions(zoneResult, profile, context)
			.filter(({ eventId }) => !context.reviewed.has(eventId))
			.slice(0, 5)
			.map(({ eventId, share }) => `${eventId} (${(share * 100).toFixed(1)} pts)`);
		lines.push(`- ${profile.id} (${percent(zoneResult.profiles[profile.id].costly)}): the unreviewed events that weigh most are ${heaviest.join(", ")}`);
	}
	for (const item of globalChecks(zoneResult, context).filter(check => /^(black|white) /u.test(check.bound))) {
		const zone = zoneResult.zones.find(candidate => candidate.mapId === Number(item.bound.split(" ")[1]));
		const open = zone.events.filter(eventId => !context.reviewed.has(eventId));
		const remedy = item.bound.startsWith("white") ? "a risk" : "a safe way out";
		lines.push(`- ${context.mapNames[zone.mapId] ?? zone.mapId}: ${open.length > 0 ? `add ${remedy} to ${open.join(", ")}` : "every event is reviewed"}, or a new event there`);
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
		`Profiles measured on ${context.data.players} regular players on ${context.data.measuredAt}. Costly outcome: score <= ${COSTLY}. Method and bounds: references/balance.md.`,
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
	lines.push("", `Population (real profiles, weighted): ${percent(zoneResult.population)} costly.`, "", "## Where to act", "", ...guidance(zoneResult, context));
	lines.push("", "## Maps", "", "Costly share (%) per profile.", "");
	const ids = context.data.profiles.map(profile => profile.id);
	lines.push(`| map | visits | ${ids.join(" | ")} |`, `|---|---:|${ids.map(() => "---:").join("|")}|`);
	for (const zone of [...zoneResult.zones].sort((a, b) => b.visits - a.visits)) {
		lines.push(`| ${context.mapNames[zone.mapId] ?? zone.mapId} (${zone.events.join(", ")}) | ${zone.visits} | ${ids.map(id => cell(zone.profiles[id].costly)).join(" | ")} |`);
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
	console.log(`Population: ${percent(zoneResult.population)} of the outcomes cost the player.`);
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
