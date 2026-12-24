/**
 * Which choice would a player who knows every outcome make?
 *
 * Lists the choices that are the best for nearly everyone (obvious) and those never worth it for anyone (traps).
 * Usage, from the root of the repository: node .github/skills/write-event-texts/scripts/choices.mjs [event ids]
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { eventBalance, loadBalanceContext } from "./balance.mjs";
import { readJson, REPO_ROOT } from "./common.mjs";

const KARMA_POINT = 0.4; // points per karma: the balance score ignores it, an optimizing player does not
const CLOSE = 2; // a choice this close to the best one is worth taking
const OBVIOUS = { share: 0.8, margin: 3 };
const PET_TAGS = ["keenNose", "flying", "intimidating", "heavy", "mount", "climber", "diver", "grazer", "fire", "nocturnal"];

/**
 * The measured profiles, plus the common player with a pet of each tag
 */
function playerProfiles(context) {
	const folder = join(REPO_ROOT, "Core/resources/pets");
	const pets = readdirSync(folder)
		.filter(file => /^\d+\.json$/u.test(file))
		.map(file => ({ typeId: Number.parseInt(file, 10), ...readJson(join(folder, file)) }));
	const base = context.data.profiles.find(({ id }) => id === "confirmé-moyen");
	return [
		...context.data.profiles,
		...PET_TAGS.map(tag => {
			const { typeId, rarity, tags } = pets.find(pet => pet.tags?.includes(tag));
			return { ...base, id: `pet-${tag}`, ownsPet: true, pet: { typeId, rarity, tags } };
		})
	];
}

/**
 * Mean value of each choice for a profile, best first
 */
function rankedChoices(eventId, event, profile, context) {
	return Object.entries(eventBalance(eventId, event, profile, context).choices)
		.filter(([name, { outcomes }]) => name !== "end" && outcomes.length > 0)
		.map(([name, { outcomes, mean }]) => {
			const karma = outcomes.reduce((sum, { id }) => sum + (event.possibilities[name].outcomes[id].karma ?? 0), 0) / outcomes.length;
			return { name, value: mean + KARMA_POINT * karma };
		})
		.sort((a, b) => b.value - a.value);
}

function eventChoices(eventId, event, profiles, context) {
	const rankings = profiles.map(profile => rankedChoices(eventId, event, profile, context)).filter(({ length }) => length > 1);
	const names = Object.keys(event.possibilities).filter(name => name !== "end");
	const share = predicate => rankings.filter(predicate).length / rankings.length;
	const choices = names.map(name => ({
		name,
		best: share(([first]) => first.name === name),
		close: share(ranking => ranking.some(choice => choice.name === name && ranking[0].value - choice.value <= CLOSE))
	}));
	const margins = rankings.map(([first, second]) => first.value - second.value).sort((a, b) => a - b);
	const margin = margins[Math.floor(margins.length / 2)];
	return {
		choices,
		margin,
		obvious: choices.find(({ best }) => best >= OBVIOUS.share && margin >= OBVIOUS.margin),
		traps: choices.filter(({ close }) => close === 0)
	};
}

const context = loadBalanceContext();
const profiles = playerProfiles(context);
const wanted = process.argv.slice(2);
const percent = value => `${Math.round(value * 100)} %`;
for (const [eventId, event] of Object.entries(context.events)) {
	if ((wanted.length > 0 && !wanted.includes(eventId)) || Object.keys(event.possibilities).length < 3) {
		continue;
	}
	const { choices, margin, obvious, traps } = eventChoices(eventId, event, profiles, context);
	if (wanted.length > 0) {
		console.log(`${eventId}: margin ${margin.toFixed(1)}`);
		choices.forEach(({ name, best, close }) => console.log(`  ${name}: best for ${percent(best)}, close to the best for ${percent(close)}`));
	}
	if (obvious) {
		console.log(`${eventId}: obvious choice ${obvious.name} (best for ${percent(obvious.best)}, margin ${margin.toFixed(1)})`);
	}
	if (traps.length > 0) {
		console.log(`${eventId}: never worth it ${traps.map(({ name }) => name).join(", ")}`);
	}
}
