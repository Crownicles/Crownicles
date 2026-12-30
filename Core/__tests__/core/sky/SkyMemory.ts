/*
 * In-memory sky calendar and observations, standing for the database tables in the unit tests
 */
import { vi } from "vitest";
import {
	SkyEvent, SkyEvents
} from "../../../src/core/database/game/models/SkyEvent";
import { PlayerSkyObservations } from "../../../src/core/database/game/models/PlayerSkyObservation";
import { PlayerSpecialItems } from "../../../src/core/database/game/models/PlayerSpecialItem";
import { SkyEventType } from "../../../../Lib/src/constants/SkyConstants";

type StoredEvent = {
	id: number;
	type: SkyEventType;
	externalId: string;
	startDate: Date;
	endDate: Date;
	data: string;
	source: string;
	contributedAt: Date | null;
	save: () => Promise<void>;
};

export type SkyMemory = {
	events: SkyEvent[];
	observations: { playerId: number; skyEventId: number; eventType: SkyEventType; hazardous: boolean }[];
	items: Set<string>;
	add: (type: SkyEventType, payload: object, window?: { start?: Date; end?: Date; externalId?: string; source?: string }) => SkyEvent;
};

const HOUR = 3_600_000;

function buildEvent(stored: StoredEvent): SkyEvent {
	return Object.assign(Object.create(SkyEvent.prototype), stored) as SkyEvent;
}

export function mockSkyMemory(): SkyMemory {
	const memory: SkyMemory = {
		events: [],
		observations: [],
		items: new Set(),
		add(type, payload, window = {}) {
			const event = buildEvent({
				id: memory.events.length + 1,
				type,
				externalId: window.externalId ?? `${type}-${memory.events.length + 1}`,
				startDate: window.start ?? new Date(Date.now() - HOUR),
				endDate: window.end ?? new Date(Date.now() + HOUR),
				data: JSON.stringify(payload),
				source: window.source ?? "fallback",
				contributedAt: null,
				save: () => Promise.resolve()
			});
			memory.events.push(event);
			return event;
		}
	};
	mockEventQueries(memory);
	mockEventWrites(memory);
	mockObservations(memory);
	mockSpecialItems(memory);
	return memory;
}

const byStart = (a: SkyEvent, b: SkyEvent): number => a.startDate.getTime() - b.startDate.getTime() || a.id - b.id;

function mockEventQueries(memory: SkyMemory): void {
	const matching = (accepts: (event: SkyEvent) => boolean): SkyEvent[] => memory.events.filter(accepts).sort(byStart);
	const ofType = (type: SkyEventType): SkyEvent[] => matching(event => event.type === type);
	const runningBefore = (types: readonly SkyEventType[], now: Date, startsBy: (event: SkyEvent) => boolean): SkyEvent[] =>
		matching(event => types.includes(event.type) && event.endDate > now && startsBy(event));

	vi.spyOn(SkyEvents, "getActive").mockImplementation((types, now) => Promise.resolve(runningBefore(types, now, event => event.startDate <= now)));
	vi.spyOn(SkyEvents, "getBefore").mockImplementation((types, now, until) => Promise.resolve(runningBefore(types, now, event => event.startDate < until)));
	vi.spyOn(SkyEvents, "getSince").mockImplementation((type, since) => Promise.resolve(ofType(type).filter(event => event.startDate >= since)));
	vi.spyOn(SkyEvents, "getByExternalId").mockImplementation((type, externalId) =>
		Promise.resolve(ofType(type).find(event => event.externalId === externalId) ?? null));
	vi.spyOn(SkyEvents, "existsWithExternalIdPrefix").mockImplementation((type, prefix) =>
		Promise.resolve(ofType(type).some(event => event.externalId.startsWith(prefix))));
	vi.spyOn(SkyEvents, "getLatestStart").mockImplementation(type => Promise.resolve(ofType(type).at(-1)?.startDate ?? null));
}

function mockEventWrites(memory: SkyMemory): void {
	vi.spyOn(SkyEvents, "planIfAbsent").mockImplementation(event => {
		if (memory.events.some(other => other.type === event.type && other.externalId === event.externalId)) {
			return Promise.resolve(false);
		}
		memory.add(event.type, event.payload, {
			start: event.startDate, end: event.endDate, externalId: event.externalId, source: event.source
		});
		return Promise.resolve(true);
	});
	vi.spyOn(SkyEvents, "claimContribution").mockImplementation((id, now) => {
		const event = memory.events.find(candidate => candidate.id === id)!;
		if (event.contributedAt) {
			return Promise.resolve(false);
		}
		Object.assign(event, { contributedAt: now });
		return Promise.resolve(true);
	});
}

function mockObservations(memory: SkyMemory): void {
	vi.spyOn(PlayerSkyObservations, "hasObserved").mockImplementation((playerId, skyEventId) =>
		Promise.resolve(memory.observations.some(observation => observation.playerId === playerId && observation.skyEventId === skyEventId)));
	vi.spyOn(PlayerSkyObservations, "record").mockImplementation((playerId, event) => {
		memory.observations.push({
			playerId, skyEventId: event.id, eventType: event.type, hazardous: event.isHazardous()
		});
		return Promise.resolve();
	});
	vi.spyOn(PlayerSkyObservations, "getOfPlayer").mockImplementation(playerId =>
		Promise.resolve(memory.observations.filter(observation => observation.playerId === playerId) as never));
}

function mockSpecialItems(memory: SkyMemory): void {
	vi.spyOn(PlayerSpecialItems, "has").mockImplementation((playerId, itemId) => Promise.resolve(memory.items.has(`${playerId}:${itemId}`)));
	vi.spyOn(PlayerSpecialItems, "give").mockImplementation((playerId, itemId) => {
		const key = `${playerId}:${itemId}`;
		const given = !memory.items.has(key);
		memory.items.add(key);
		return Promise.resolve(given);
	});
	vi.spyOn(PlayerSpecialItems, "getOfPlayer").mockImplementation(playerId => Promise.resolve([...memory.items]
		.filter(key => key.startsWith(`${playerId}:`))
		.map(key => key.split(":")[1] as never)));
}
