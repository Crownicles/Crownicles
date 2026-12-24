import { isOutcomeValidForProfile } from "./balance-requirements.mjs";

/**
 * Score of an outcome, in points: 1 point is about 1 % of the player's health
 */
export const SCORE = {
	healthPercent: 1, // per percent of the player's maximum health
	minutes: -1 / 20, // per minute the player is blocked (1 h = -3, a wound with hurt = -15)
	timeGain: 1 / 20, // per minute won on the next trip
	coins: 1 / 25, // per coin (250 coins = 10)
	item: 10,
	pet: 10, // a pet given by the event
	gem: 5,
	token: 1,
	experience: 1 / 40,
	material: 2, // per material given (or taken, negative)
	food: { commonFood: 0.4, herbivorousFood: 5, carnivorousFood: 5, ultimateFood: 12 }, // per ration given to the guild: half its shop price in coins
	energy: 1 / 50,
	scorePoints: 1 / 1000,
	petLove: 1,
	wellFed: 5, // the digestion gives 5 % of the health back and keeps the hunger away
	death: -100,
	fightEnergy: -3 // a fight uses energy, won or lost
};

// An outcome is costly under this score, rewarding above
export const COSTLY = -10;
export const REWARDING = 5;

/**
 * Minutes the outcome costs the player: lostTime for occupied (and sleeping when set), the effect's own duration otherwise,
 * plus the time lost beside an affection. A full stomach costs nothing by itself
 */
function blockedMinutes(outcome, effects) {
	if (!outcome.effect || outcome.effect === "none") {
		return 0;
	}
	const timedSleep = outcome.effect === "sleeping" && outcome.lostTime > 0;
	if (outcome.effect === "occupied" || timedSleep) {
		return outcome.lostTime ?? 0;
	}
	const duration = outcome.effect === "wellFed" ? 0 : effects[outcome.effect] ?? 0;
	return outcome.effect === "sleeping" ? duration : duration + (outcome.lostTime ?? 0);
}

function materialScore(result) {
	const consumed = result.consumeMaterials ? [result.consumeMaterials].flat().reduce((sum, filter) => sum + filter.quantity, 0) : 0;
	return SCORE.material * ((result.giveMaterials?.quantity ?? 0) - consumed);
}

function foodScore({ giveFood }) {
	return giveFood ? SCORE.food[giveFood.type] * giveFood.quantity : 0;
}

/**
 * Score of what an outcome (or the result of a fight) gives and takes, for a profile
 */
function rewardScore(result, profile, effects) {
	const amount = key => result[key] ?? 0;
	return SCORE.healthPercent * 100 * amount("health") / profile.maxHealth
		+ SCORE.minutes * blockedMinutes(result, effects)
		+ SCORE.timeGain * amount("timeGain")
		+ SCORE.coins * amount("money")
		+ (result.randomItem ? SCORE.item : 0)
		+ (result.givePet || result.randomPet ? SCORE.pet : 0)
		+ SCORE.scorePoints * amount("bonusPoints")
		+ SCORE.gem * amount("gems")
		+ SCORE.token * amount("tokens")
		+ SCORE.experience * (amount("bonusExperience") + amount("experience"))
		+ materialScore(result)
		+ foodScore(result)
		+ SCORE.energy * amount("energy")
		+ (profile.pet ? SCORE.petLove * amount("petLove") : 0)
		+ (result.effect === "wellFed" ? SCORE.wellFed : 0)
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
