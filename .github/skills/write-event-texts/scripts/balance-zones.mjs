import { eventBalance } from "./balance-scoring.mjs";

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
