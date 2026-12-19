import { BOUNDS } from "./balance-checks.mjs";
import { percent, profileList } from "./balance-format.mjs";
import { eventBalance } from "./balance-scoring.mjs";
import { zoneBalance } from "./balance-zones.mjs";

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
	if (RISKY_CHOICE.test(name)) {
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
	if (name === "end") {
		return;
	}
	if (profile.weight > 0 && choice.outcomes.length < EVENT_HINTS.outcomes) {
		add(`few ${name}`, `${name} offers only {count} outcomes (at least ${EVENT_HINTS.outcomes})`, choice.outcomes.length);
	}
	choiceCostHints(name, choice, scope, add);
	if (choice.rewarding > EVENT_HINTS.generousChoice && isOverRewarded(choice.mean, profile, context)) {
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
