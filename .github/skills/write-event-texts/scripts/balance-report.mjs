import { BOUNDS, globalChecks } from "./balance-checks.mjs";
import { percent, signed } from "./balance-format.mjs";
import { eventHints } from "./balance-hints.mjs";
import { COSTLY, REWARDING, eventBalance } from "./balance-scoring.mjs";
import { contributions, zoneBalance } from "./balance-zones.mjs";

const pair = result => `${Math.round(result.costly * 100)}/${Math.round(result.rewarding * 100)}`;

/**
 * Detail of an event: for each profile, the costly share of each choice
 */
export function eventDetail(eventId, context) {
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
export function fullReport(context) {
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
