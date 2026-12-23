/*
 * What the astronomer tells: a fallen fireball first, the asteroid of the day and what the sky holds next
 */
import {
	SkyEvent, SkyEvents
} from "../database/game/models/SkyEvent";
import {
	SKY_EVENT_TYPES, SkyConstants, SkyEventType
} from "../../../../Lib/src/constants/SkyConstants";
import {
	SkyAsteroid, SkyEventView
} from "../../../../Lib/src/types/SkyEvent";
import { hoursToMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { dayKey } from "./SkyNights";

const AGENDA_TYPES: readonly SkyEventType[] = [
	SKY_EVENT_TYPES.RENDEZVOUS,
	SKY_EVENT_TYPES.GRAZER,
	SKY_EVENT_TYPES.FULL_MOON,
	SKY_EVENT_TYPES.ECLIPSE,
	SKY_EVENT_TYPES.AURORA,
	SKY_EVENT_TYPES.AURORA_FORECAST
];

export type SkyAgenda = {
	fireball?: SkyEventView;
	dayObject?: SkyAsteroid;
	agenda: SkyEventView[];
};

/**
 * A measured aurora replaces the forecast of its night
 */
function withoutConfirmedForecasts(events: SkyEvent[]): SkyEvent[] {
	const auroraNights = new Set(events.filter(event => event.type === SKY_EVENT_TYPES.AURORA).map(event => event.externalId));
	return events.filter(event => event.type !== SKY_EVENT_TYPES.AURORA_FORECAST || !auroraNights.has(event.externalId));
}

/**
 * The events the astronomer has room to tell: the rarer ones are never pushed out by the nightly rendezvous
 */
function pickAgenda(events: SkyEvent[]): SkyEvent[] {
	const isRendezvous = (event: SkyEvent): boolean => event.type === SKY_EVENT_TYPES.RENDEZVOUS;
	const told = new Set([...events.filter(event => !isRendezvous(event)), ...events.filter(isRendezvous)]
		.slice(0, SkyConstants.AGENDA_MAX_ENTRIES));
	return events.filter(event => told.has(event));
}

export async function getSkyAgenda(now: Date): Promise<SkyAgenda> {
	const until = new Date(now.getTime() + hoursToMilliseconds(SkyConstants.AGENDA_HOURS));
	const [
		fireballs,
		dayObject,
		upcoming
	] = await Promise.all([
		SkyEvents.getActive([SKY_EVENT_TYPES.FIREBALL], now),
		SkyEvents.getByExternalId(SKY_EVENT_TYPES.DAY_OBJECT, dayKey(now)),
		SkyEvents.getBefore(AGENDA_TYPES, now, until)
	]);
	const fireball = fireballs.at(-1);
	return {
		...fireball ? { fireball: fireball.toView() } : {},
		...dayObject ? { dayObject: dayObject.getPayload<typeof SKY_EVENT_TYPES.DAY_OBJECT>().asteroid } : {},
		agenda: pickAgenda(withoutConfirmedForecasts(upcoming))
			.map(event => event.toView())
	};
}
