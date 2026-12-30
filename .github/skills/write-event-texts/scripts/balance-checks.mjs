import { percent, profileList, signed } from "./balance-format.mjs";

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

function isBetter(better, weaker) {
	if (better === weaker) {
		return false;
	}
	return better.rank.band >= weaker.rank.band && better.rank.tier >= weaker.rank.tier;
}

function checkInversions(real, kind, share, check) {
	const bound = kind.bounds[3];
	const inversion = BOUNDS[bound];
	const inversions = real.flatMap(weaker => real
		.filter(better => isBetter(better, weaker) && kind.worse(share(better.id), share(weaker.id)) > inversion)
		.map(better => `${better.id} ${percent(share(better.id))} against ${weaker.id} ${percent(share(weaker.id))}`));
	check(bound, inversions.length === 0, inversions.length === 0
		? `no better profile ${kind.inverted} than a weaker one (by more than ${percent(inversion)})`
		: `better profiles that ${kind.inverted} than weaker ones (by more than ${percent(inversion)}): ${inversions.join(", ")}`);
}

function checkVariants({ variants, reference }, key, share, check) {
	const kind = SHARE_KINDS[key];
	const outliers = variants.filter(variant => kind.worse(share(variant.id), share(variant.base)) > BOUNDS.variantGap);
	check(`variants ${key}`, outliers.length === 0, `variants: ${(outliers.length === 0 ? variants : outliers)
		.map(variant => `${variant.id} ${percent(share(variant.id))}`).join(", ")}, against ${percent(share(reference))} for ${variants[0]?.base} (${kind.variant})`);
}

function checkProfileShares(zoneResult, context, real, check) {
	const variants = context.data.profiles.filter(profile => profile.base);
	for (const [key, kind] of Object.entries(SHARE_KINDS)) {
		const share = id => zoneResult.profiles[id][key];
		const most = real.reduce((a, b) => (share(b.id) > share(a.id) ? b : a));
		const least = real.reduce((a, b) => (share(b.id) < share(a.id) ? b : a));
		const [max, min, gap] = kind.bounds.map(name => BOUNDS[name]);
		const over = context.data.profiles.filter(profile => share(profile.id) > max);
		check(kind.bounds[0], over.length === 0, over.length === 0
			? `the profile that ${kind.verb} most often, ${most.id}, ${kind.verb} ${percent(share(most.id))} of the time (at most ${percent(max)})`
			: `${over.map(profile => `${profile.id} ${percent(share(profile.id))}`).join(", ")} ${kind.verb} more than ${percent(max)} of the time`);
		check(kind.bounds[1], share(least.id) >= min,
			`the profile that ${kind.verb} least often, ${least.id}, ${kind.verb} ${percent(share(least.id))} of the time (at least ${percent(min)})`);
		check(kind.bounds[2], share(most.id) - share(least.id) <= gap,
			`${most.id} ${kind.verb} ${percent(share(most.id))}, ${least.id} ${percent(share(least.id))}: a gap of ${percent(share(most.id) - share(least.id))} (at most ${percent(gap)})`);
		checkInversions(real, kind, share, check);
		checkVariants({ variants, reference: variants[0]?.base ?? most.id }, key, share, check);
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
