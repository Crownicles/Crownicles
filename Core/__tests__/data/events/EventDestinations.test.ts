import {
	describe, expect, it
} from "vitest";
import {
	readdirSync, readFileSync
} from "fs";
import { resolve } from "path";
import { Effect } from "../../../../Lib/src/types/Effect";

const RESOURCES_DIRECTORY = resolve(__dirname, "../../../resources");
const FRENCH_EVENTS = resolve(__dirname, "../../../../Lang/fr/events.json");

// A time gain leaves the player part of the trip to walk
const TIME_GAIN_MAX_TRIP_SHARE = 0.5;

type Outcome = {
	goBackToPreviousMap?: boolean;
	avoidPreviousMap?: boolean;
	timeGain?: number;
	fight?: Partial<Record<"won" | "lost", { effect?: string }>>;
	forceStayInCity?: boolean;
	effect?: string;
	lostTime?: number;
	mapLink?: number;
	mapTypesDestination?: string[];
	mapTypesExcludeDestination?: string[];
};

type BigEvent = {
	triggers?: { mapId?: number }[];
	possibilities: Record<string, { outcomes: Record<string, Outcome> }>;
};

function readJsonFiles<T>(directory: string): Map<number, T> {
	const files = readdirSync(resolve(RESOURCES_DIRECTORY, directory)).filter(file => file.endsWith(".json"));
	return new Map(files.map(file => [parseInt(file, 10), JSON.parse(readFileSync(resolve(RESOURCES_DIRECTORY, directory, file), "utf8")) as T]));
}

/**
 * Whether an outcome, or the end of its fight, gives an alteration drawing the next destination at random (lost)
 */
function drawsDestinationAtRandom(outcome: Outcome): boolean {
	return [outcome.effect, outcome.fight?.won?.effect, outcome.fight?.lost?.effect]
		.some(effect => effect !== undefined && Effect.getById(effect)?.effects?.randomDestination === true);
}

/**
 * Whether an outcome chooses where the player goes next (see getNextMapLink in PossibilityOutcome.ts)
 */
function forcesDestination(outcome: Outcome): boolean {
	return Boolean(outcome.mapLink || outcome.goBackToPreviousMap || outcome.mapTypesDestination || outcome.mapTypesExcludeDestination);
}

describe("Big event destinations", () => {
	it("should only send the player to a map type connected to the map where the event happens", () => {
		const mapTypes = new Map([...readJsonFiles<{ type: string }>("mapLocations")].map(([id, location]) => [id, location.type]));
		const neighbours = new Map<number, number[]>();
		for (const link of readJsonFiles<{ startMap: number; endMap: number }>("mapLinks").values()) {
			neighbours.set(link.startMap, [...neighbours.get(link.startMap) ?? [], link.endMap]);
		}

		const unreachable: string[] = [];
		for (const [eventId, event] of readJsonFiles<BigEvent>("events")) {
			const eventMaps = (event.triggers ?? []).flatMap(trigger => (trigger.mapId === undefined ? [] : [trigger.mapId]));
			for (const [possibilityName, possibility] of Object.entries(event.possibilities)) {
				for (const [outcomeId, outcome] of Object.entries(possibility.outcomes)) {
					if (!outcome.mapTypesDestination && !outcome.mapTypesExcludeDestination) {
						continue;
					}
					for (const mapId of eventMaps) {
						const reachable = (neighbours.get(mapId) ?? []).some(neighbour => {
							const type = mapTypes.get(neighbour) ?? "";
							return (outcome.mapTypesDestination?.includes(type) ?? true)
								&& !(outcome.mapTypesExcludeDestination?.includes(type) ?? false);
						});
						if (!reachable) {
							unreachable.push(`${eventId}.${possibilityName}.${outcomeId} (map ${mapId})`);
						}
					}
				}
			}
		}

		expect(unreachable).toEqual([]);
	});

	// The U-turn is impossible towards a city or through a one way link: the outcome then needs a destination, or the choice would vanish (#4844)
	it("should give every go back outcome a destination to use when the U-turn is impossible", () => {
		const withoutFallback = [...readJsonFiles<BigEvent>("events")].flatMap(([eventId, event]) => Object.entries(event.possibilities)
			.flatMap(([possibilityName, possibility]) => Object.entries(possibility.outcomes)
				.filter(([, outcome]) => outcome.goBackToPreviousMap && !outcome.mapTypesDestination)
				.map(([outcomeId]) => `${eventId}.${possibilityName}.${outcomeId}`)));

		expect(withoutFallback).toEqual([]);
	});

	// Only a destination drawn among map types can leave the previous map out: a forced link or a U-turn goes where it says
	it("should only avoid the previous map when the outcome draws its destination among map types", () => {
		const misplaced = [...readJsonFiles<BigEvent>("events")].flatMap(([eventId, event]) => Object.entries(event.possibilities)
			.flatMap(([possibilityName, possibility]) => Object.entries(possibility.outcomes)
				.filter(([, outcome]) => Object.hasOwn(outcome, "avoidPreviousMap")
					&& (outcome.avoidPreviousMap !== true || !outcome.mapTypesDestination || outcome.goBackToPreviousMap || outcome.mapLink !== undefined))
				.map(([outcomeId]) => `${eventId}.${possibilityName}.${outcomeId}`)));

		expect(misplaced).toEqual([]);
	});

	// A forced destination skips the random draw, which would then only play at the next departure, far from the text
	it("should not choose the destination of an outcome whose alteration draws it at random", () => {
		const forcing = [...readJsonFiles<BigEvent>("events")].flatMap(([eventId, event]) => Object.entries(event.possibilities)
			.flatMap(([possibilityName, possibility]) => Object.entries(possibility.outcomes)
				.filter(([, outcome]) => drawsDestinationAtRandom(outcome) && forcesDestination(outcome))
				.map(([outcomeId]) => `${eventId}.${possibilityName}.${outcomeId}`)));

		expect(forcing).toEqual([]);
	});

	// The time gain is told at the first report of the trip the outcome starts: the trip has to start right after it
	it("should only gain time on a trip the outcome starts right away, for at most half of it", () => {
		const links = [...readJsonFiles<{ startMap: number; endMap: number; tripDuration: number }>("mapLinks")];
		const mapTypes = new Map([...readJsonFiles<{ type: string }>("mapLocations")].map(([id, location]) => [id, location.type]));
		const wrong: string[] = [];
		for (const [eventId, event] of readJsonFiles<BigEvent>("events")) {
			const eventMaps = (event.triggers ?? []).flatMap(trigger => (trigger.mapId === undefined ? [] : [trigger.mapId]));
			for (const [possibilityName, possibility] of Object.entries(event.possibilities)) {
				for (const [outcomeId, outcome] of Object.entries(possibility.outcomes)) {
					if (outcome.timeGain === undefined) {
						continue;
					}
					const trips = links.filter(([linkId, link]) => linkId === outcome.mapLink
						|| (eventMaps.includes(link.startMap) && (outcome.mapTypesDestination ?? []).includes(mapTypes.get(link.endMap) ?? "")))
						.map(([, link]) => link.tripDuration);
					const delaysTheTrip = outcome.fight || outcome.forceStayInCity || outcome.effect || outcome.lostTime;
					if (!Number.isInteger(outcome.timeGain) || outcome.timeGain < 1 || trips.length === 0 || delaysTheTrip
						|| outcome.timeGain > Math.min(...trips) * TIME_GAIN_MAX_TRIP_SHARE) {
						wrong.push(`${eventId}.${possibilityName}.${outcomeId}`);
					}
				}
			}
		}

		expect(wrong).toEqual([]);
	});

	it("should tell every time gain with the text of its outcome, and no other", () => {
		const texts = JSON.parse(readFileSync(FRENCH_EVENTS, "utf8")) as Record<string, { possibilities: Record<string, { timeGains?: Record<string, string> }> }>;
		const mismatched = [...readJsonFiles<BigEvent>("events")].flatMap(([eventId, event]) => Object.entries(event.possibilities)
			.flatMap(([possibilityName, possibility]) => {
				const told = texts[eventId]?.possibilities[possibilityName]?.timeGains ?? {};
				const gaining = Object.entries(possibility.outcomes).filter(([, outcome]) => outcome.timeGain !== undefined).map(([outcomeId]) => outcomeId);
				return [...gaining.filter(outcomeId => typeof told[outcomeId] !== "string"), ...Object.keys(told).filter(outcomeId => !gaining.includes(outcomeId))]
					.map(outcomeId => `${eventId}.${possibilityName}.${outcomeId}`);
			}));

		expect(mismatched).toEqual([]);
	});
});

