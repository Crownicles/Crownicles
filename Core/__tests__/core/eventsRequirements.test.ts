import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { KarmaConstants } from '../../../Lib/src/constants/KarmaConstants';

const EVENTS_DIR = path.resolve(__dirname, '../../resources/events');
const PETS_DIR = path.resolve(__dirname, '../../resources/pets');
const MAP_LOCATIONS_DIR = path.resolve(__dirname, '../../resources/mapLocations');
const MAP_LINKS_DIR = path.resolve(__dirname, '../../resources/mapLinks');

type Range = { min?: number; max?: number };
type TraceReference = { eventId: number; introVariant: string };

interface OutcomeRequirements {
	level?: Range;
	karma?: Range;
	health?: Range;
	attack?: Range;
	defense?: Range;
	speed?: Range;
	energyPercent?: Range;
	money?: Range;
	cookingLevel?: Range;
	weaponLevel?: Range;
	armorLevel?: Range;
	petRarity?: Range;
	hasPet?: boolean;
	validClassIds?: number[];
	validPetTypeIds?: number[];
	excludedPetTypeIds?: number[];
	petTags?: string[];
	weaponTags?: string[];
	equipment?: string[];
	badges?: string[];
	introVariant?: string;
	excludedIntroVariants?: string[];
	traces?: TraceReference[];
	excludedTraces?: TraceReference[];
	campaignCurrentMissionId?: number;
	materials?: { quantity?: Range };
	enchantment?: object;
}

interface Outcome {
	requirements?: OutcomeRequirements;
	consumeMaterials?: { quantity: number } | { quantity: number }[];
	useBed?: boolean;
	introVariant?: string;
	removeIntroVariant?: boolean;
	mapTypesDestination?: string[];
	avoidPreviousMap?: boolean;
}

interface Possibility {
	outcomes?: Record<string, Outcome>;

	/** The possibility only shows to the players who meet it */
	condition?: { level?: number };
}

interface Event {
	triggers?: { mapId?: number; mapAttributes?: string[] }[];
	possibilities?: Record<string, Possibility>;
}

const RANGE_KEYS = ['level', 'karma', 'health', 'attack', 'defense', 'speed', 'energyPercent', 'money', 'cookingLevel', 'weaponLevel', 'armorLevel'] as const;

const PETS: Record<number, { rarity: number; tags: string[] }> = Object.fromEntries(
	fs.readdirSync(PETS_DIR)
		.filter(f => f.endsWith('.json'))
		.map(f => {
			const pet = JSON.parse(fs.readFileSync(path.join(PETS_DIR, f), 'utf-8'));
			return [parseInt(f, 10), { rarity: pet.rarity as number, tags: (pet.tags ?? []) as string[] }];
		})
);

function readJsonDirectory<T>(directory: string): [number, T][] {
	return fs.readdirSync(directory)
		.filter(f => f.endsWith('.json'))
		.map(f => [parseInt(f, 10), JSON.parse(fs.readFileSync(path.join(directory, f), 'utf-8')) as T]);
}

const MAP_LOCATIONS = new Map(readJsonDirectory<{ type: string; attribute?: string }>(MAP_LOCATIONS_DIR));
const MAP_LINKS = readJsonDirectory<{ startMap: number; endMap: number }>(MAP_LINKS_DIR).map(([, link]) => link);

/**
 * Where the event happens and where the player comes from: one arrival per link leading to a map the event triggers on
 */
type Arrival = { mapId: number; previousMapId: number };

function arrivalsOf(event: Event): Arrival[] {
	const mapIds = new Set((event.triggers ?? []).flatMap(trigger => {
		if (trigger.mapId !== undefined) {
			return [trigger.mapId];
		}
		return [...MAP_LOCATIONS].filter(([, location]) => trigger.mapAttributes?.includes(location.attribute ?? '')).map(([mapId]) => mapId);
	}));
	return MAP_LINKS.filter(link => mapIds.has(link.endMap)).map(link => ({ mapId: link.endMap, previousMapId: link.startMap }));
}

/**
 * Whether an outcome avoiding the previous map still has a destination for this arrival (the engine hides it otherwise)
 */
function hasDestinationLeft(outcome: Outcome, arrival: Arrival): boolean {
	return outcome.avoidPreviousMap !== true || MAP_LINKS.some(link => link.startMap === arrival.mapId
		&& link.endMap !== arrival.previousMapId
		&& (outcome.mapTypesDestination ?? []).includes(MAP_LOCATIONS.get(link.endMap)?.type ?? ''));
}

/**
 * A player profile: one value per checked dimension. A pet is a type and a rarity (or none),
 * materials are either none or plenty of everything, and the equipment either has no enchantment or has every one.
 */
type Profile = Record<string, unknown>;

type Dimension = {
	name: string;
	values: unknown[];
	/** Whether the outcome constrains this dimension */
	constrains: (outcome: Outcome) => boolean;
	/** Whether the outcome is possible for this value of the dimension */
	accepts: (outcome: Outcome, value: unknown) => boolean;
};

const isInRange = (range: Range | undefined, value: number): boolean =>
	!range || ((range.min === undefined || value >= range.min) && (range.max === undefined || value <= range.max));

function rangeBoundaries(outcomes: Outcome[], key: typeof RANGE_KEYS[number]): number[] {
	const values = new Set<number>([key === 'karma' ? 0 : 1]);
	for (const outcome of outcomes) {
		const range = outcome.requirements?.[key];
		for (const bound of [range?.min, range?.max]) {
			if (bound !== undefined) {
				[bound - 1, bound, bound + 1].forEach(v => values.add(v));
			}
		}
	}
	if (key === 'karma') {
		return [...values].filter(v => v >= KarmaConstants.MIN && v <= KarmaConstants.MAX);
	}
	// A player in an event has at least 1 health point; energy is a percentage
	return [...values].filter(v => v >= (key === 'health' ? 1 : 0))
		.filter(v => key !== 'energyPercent' || v <= 100);
}

function buildDimensions(outcomes: Outcome[], arrivals: Arrival[], leftVariants: string[]): Dimension[] {
	const dimensions: Dimension[] = RANGE_KEYS.map(key => ({
		name: key,
		values: rangeBoundaries(outcomes, key),
		constrains: o => o.requirements?.[key] !== undefined,
		accepts: (o, value) => isInRange(o.requirements?.[key], value as number)
	}));

	const classes = [...new Set(outcomes.flatMap(o => o.requirements?.validClassIds ?? []))];
	dimensions.push({
		name: 'class',
		values: [-1, ...classes],
		constrains: o => o.requirements?.validClassIds !== undefined,
		accepts: (o, value) => !o.requirements?.validClassIds || o.requirements.validClassIds.includes(value as number)
	});

	// Pets listed by id, and every pet carrying a tag an outcome asks for
	const askedTags = new Set(outcomes.flatMap(o => o.requirements?.petTags ?? []));
	const petTypes = [...new Set([
		...outcomes.flatMap(o => [...o.requirements?.validPetTypeIds ?? [], ...o.requirements?.excludedPetTypeIds ?? []]),
		...Object.entries(PETS).filter(([, pet]) => pet.tags.some(tag => askedTags.has(tag)))
			.map(([type]) => parseInt(type, 10))
	])];
	const rarities = new Set<number>();
	for (const o of outcomes) {
		const range = o.requirements?.petRarity;
		for (const bound of [range?.min, range?.max]) {
			if (bound !== undefined) {
				[bound - 1, bound, bound + 1].forEach(r => rarities.add(r));
			}
		}
	}
	// A pet away on an expedition is owned (hasPet) but takes no part in the event: it matches no other pet condition
	type PetProfile = { type: number; rarity: number; tags: string[] } | 'away' | null;
	const asksOwnership = outcomes.some(o => o.requirements?.hasPet !== undefined);
	const pets: PetProfile[] = [
		null,
		...(asksOwnership ? ['away' as const] : []),
		...petTypes.map(type => ({ type, rarity: PETS[type]?.rarity ?? 0, tags: PETS[type]?.tags ?? [] })),
		...[...rarities].filter(r => r >= 1).map(rarity => ({ type: -1, rarity, tags: [] }))
	];
	dimensions.push({
		name: 'pet',
		values: pets,
		constrains: o => o.requirements?.validPetTypeIds !== undefined || o.requirements?.excludedPetTypeIds !== undefined || o.requirements?.petRarity !== undefined || o.requirements?.petTags !== undefined || o.requirements?.hasPet !== undefined,
		accepts: (o, value) => {
			const req = o.requirements;
			if (req?.hasPet !== undefined && (value !== null) !== req.hasPet) {
				return false;
			}
			const pet = value === 'away' ? null : value as PetProfile & object | null;
			if (req?.validPetTypeIds && (!pet || !req.validPetTypeIds.includes(pet.type))) {
				return false;
			}
			if (req?.excludedPetTypeIds && pet && req.excludedPetTypeIds.includes(pet.type)) {
				return false;
			}
			if (req?.petTags && (!pet || !req.petTags.some(tag => pet.tags.includes(tag)))) {
				return false;
			}
			return !req?.petRarity || (pet !== null && isInRange(req.petRarity, pet.rarity));
		}
	});

	dimensions.push({
		name: 'materials',
		values: [0, Number.MAX_SAFE_INTEGER],
		constrains: o => o.requirements?.materials !== undefined || o.consumeMaterials !== undefined,
		accepts: (o, value) => isInRange(o.requirements?.materials?.quantity ?? (o.requirements?.materials ? { min: 1 } : undefined), value as number)
			&& (!o.consumeMaterials || (value as number) >= [o.consumeMaterials].flat().reduce((sum, filter) => sum + filter.quantity, 0))
	});

	// A bed outcome disappears while the bed cooldown runs
	dimensions.push({
		name: 'bedOnCooldown',
		values: [false, true],
		constrains: o => o.useBed === true,
		accepts: (o, value) => !o.useBed || !(value as boolean)
	});

	// Asking for a weapon tag only adds outcomes: a weapon with every asked tag, and a weapon with none, bound the profiles
	dimensions.push({
		name: 'badges',
		values: [false, true],
		constrains: o => o.requirements?.badges !== undefined,
		accepts: (o, value) => !o.requirements?.badges || value as boolean
	});

	// The player carries no trace of the event or one of the variants its outcomes leave: each variant opens its outcomes and hides the excluded ones
	dimensions.push({
		name: 'introVariant',
		values: [null, ...leftVariants],
		constrains: o => o.requirements?.introVariant !== undefined || o.requirements?.excludedIntroVariants !== undefined,
		accepts: (o, value) => (value === null
			? o.requirements?.introVariant === undefined
			: (o.requirements?.introVariant === undefined || o.requirements.introVariant === value)
				&& !(o.requirements?.excludedIntroVariants ?? []).includes(value as string))
	});

	// For each other event whose trace is read, the player carries none of its traces or exactly one of them
	const readTraces = outcomes.flatMap(o => [...o.requirements?.traces ?? [], ...o.requirements?.excludedTraces ?? []]);
	for (const eventId of new Set(readTraces.map(trace => trace.eventId))) {
		const readsEvent = (o: Outcome): boolean => [...o.requirements?.traces ?? [], ...o.requirements?.excludedTraces ?? []]
			.some(trace => trace.eventId === eventId);
		dimensions.push({
			name: `traceOfEvent${eventId}`,
			values: [null, ...new Set(readTraces.filter(trace => trace.eventId === eventId).map(trace => trace.introVariant))],
			constrains: readsEvent,
			accepts: (o, value) => (o.requirements?.traces ?? []).every(trace => trace.eventId !== eventId || trace.introVariant === value)
				&& !(o.requirements?.excludedTraces ?? []).some(trace => trace.eventId === eventId && trace.introVariant === value)
		});
	}

	dimensions.push({
		name: 'weaponTags',
		values: [false, true],
		constrains: o => o.requirements?.weaponTags !== undefined,
		accepts: (o, value) => !o.requirements?.weaponTags || value as boolean
	});

	// A high stat does not give the equipment the text tells: the player carries none of it, or all of it
	dimensions.push({
		name: 'equipment',
		values: [false, true],
		constrains: o => o.requirements?.equipment !== undefined,
		accepts: (o, value) => !o.requirements?.equipment || value as boolean
	});

	dimensions.push({
		name: 'enchantment',
		values: [false, true],
		constrains: o => o.requirements?.enchantment !== undefined,
		accepts: (o, value) => !o.requirements?.enchantment || value as boolean
	});

	dimensions.push({
		name: 'campaign',
		values: [null],
		constrains: o => o.requirements?.campaignCurrentMissionId !== undefined,
		accepts: o => o.requirements?.campaignCurrentMissionId === undefined
	});

	// An outcome avoiding the previous map disappears for the player coming from its only destination
	dimensions.push({
		name: 'arrival',
		values: arrivals.length > 0 ? arrivals : [null],
		constrains: o => o.avoidPreviousMap === true,
		accepts: (o, value) => value === null || hasDestinationLeft(o, value as Arrival)
	});

	return dimensions.filter(d => outcomes.some(d.constrains) || d.name === 'level');
}

/**
 * Keep only the profiles to whom the possibility shows: its condition asks for a minimum level
 */
function restrictToCondition(dimensions: Dimension[], condition: Possibility['condition']): Dimension[] {
	return dimensions.map(dimension => {
		if (dimension.name === 'level' && condition?.level !== undefined) {
			return { ...dimension, values: [...new Set([condition.level, ...dimension.values as number[]])].filter(level => level >= (condition.level ?? 0)) };
		}
		return dimension;
	});
}

/**
 * Explore the profiles dimension by dimension and return one without any possible outcome, or null.
 * A branch stops as soon as a remaining outcome has no condition on the dimensions left to explore.
 */
function findProfileWithoutOutcome(candidates: Outcome[], dimensions: Dimension[], index: number, profile: Profile): Profile | null {
	if (candidates.length === 0) {
		return profile;
	}
	const remaining = dimensions.slice(index);
	if (candidates.some(o => remaining.every(d => !d.constrains(o)))) {
		return null;
	}
	const dimension = dimensions[index];
	for (const value of dimension.values) {
		const gap = findProfileWithoutOutcome(candidates.filter(o => dimension.accepts(o, value)), dimensions, index + 1, {
			...profile,
			[dimension.name]: value
		});
		if (gap) {
			return gap;
		}
	}
	return null;
}

/**
 * The requirements of an outcome that can close for good: the level and the cooking level only go up, and the
 * class stats grow with the level, so a ceiling on them ends up out of reach; a campaign mission never comes back.
 * Every other requirement (money, karma, health, energy, pet, class, equipment, materials, badges) is a state the player can reach again
 */
function requirementsThatCanCloseForGood(outcome: Outcome): string[] {
	const req = outcome.requirements ?? {};
	return [
		...(['level', 'cookingLevel', 'attack', 'defense', 'speed'] as const).filter(key => req[key]?.max !== undefined).map(key => `${key} max ${req[key]?.max}`),
		...req.campaignCurrentMissionId !== undefined ? [`campaign mission ${req.campaignCurrentMissionId}`] : []
	];
}

describe('Event requirements validation', () => {
	const files = fs.readdirSync(EVENTS_DIR).filter(f => f.endsWith('.json'));

	for (const file of files) {
		const filePath = path.join(EVENTS_DIR, file);
		const event: Event = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
		const possibilities = event.possibilities || {};
		const leftVariants = [...new Set(Object.values(possibilities).flatMap(possibility => Object.values(possibility.outcomes || {}))
			.map(outcome => outcome.introVariant)
			.filter((variant): variant is string => variant !== undefined))];

		describe(`${file}`, () => {
			for (const [possibilityName, possibility] of Object.entries(possibilities)) {
				it(`possibility '${possibilityName}' always has at least one accessible outcome`, () => {
					const outcomes = Object.values(possibility.outcomes || {});
					if (outcomes.length === 0) {
						return;
					}

					const dimensions = restrictToCondition(buildDimensions(outcomes, arrivalsOf(event), leftVariants), possibility.condition);
					const gap = findProfileWithoutOutcome(outcomes, dimensions, 0, {});
					expect(gap, `no outcome for the player profile ${JSON.stringify(gap)}`).toBeNull();
				});

				it(`possibility '${possibilityName}' has no impossible outcomes (min > max)`, () => {
					for (const [outcomeId, outcome] of Object.entries(possibility.outcomes || {})) {
						const req = outcome.requirements ?? {};
						for (const key of [...RANGE_KEYS, 'petRarity'] as const) {
							const range = req[key];
							if (range?.min !== undefined && range.max !== undefined && range.min > range.max) {
								throw new Error(`Outcome ${outcomeId} has impossible ${key} requirement: min(${range.min}) > max(${range.max})`);
							}
						}
						expect(req.karma?.min ?? KarmaConstants.MIN, `outcome ${outcomeId} asks for more karma than a player can have`).toBeLessThanOrEqual(KarmaConstants.MAX);
						expect(req.karma?.max ?? KarmaConstants.MAX, `outcome ${outcomeId} asks for less karma than a player can have`).toBeGreaterThanOrEqual(KarmaConstants.MIN);
					}
				});
			}

			const traces = new Set(Object.values(possibilities).flatMap(possibility => Object.values(possibility.outcomes || {}))
				.map(outcome => outcome.introVariant)
				.filter((trace): trace is string => trace !== undefined));
			for (const trace of traces) {
				it(`trace '${trace}' can always be removed, whatever the player becomes`, () => {
					const removers = Object.entries(possibilities).flatMap(([possibilityName, possibility]) => Object.entries(possibility.outcomes || {})
						.filter(([, outcome]) => outcome.removeIntroVariant === true && outcome.requirements?.introVariant === trace)
						.map(([outcomeId, outcome]) => ({ path: `${possibilityName}.${outcomeId}`, closing: requirementsThatCanCloseForGood(outcome) })));
					expect(removers.length, `no outcome removes the trace ${trace}: it would stay forever`).toBeGreaterThan(0);

					// A removal may ask the player to change (earn money, take a pet), but one of them must stay within reach whatever they become
					expect(removers.some(remover => remover.closing.length === 0),
						`every outcome that removes the trace ${trace} can close for good (${removers.map(remover => `${remover.path}: ${remover.closing.join(", ")}`).join("; ")}): `
						+ "a player past these bounds would keep it forever").toBe(true);
				});
			}
		});
	}
});
