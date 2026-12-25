import {
	ECLIPSE_BODIES, ECLIPSE_KINDS, SKY_EVENT_TYPES, SkyAsteroid, SkyEventDetails, SkyEventView, SkyObservation, SkyReward
} from "ws-packets/src/objects/Sky";
import { MaterialQuantity } from "ws-packets/src/objects/MaterialQuantity";
import { SkyObserveRes } from "ws-packets/src/fromServer/sky/SkyObserveRes";
import { AppIcons } from "@/src/AppIcons";
import {
	joinLines, joinParagraphs
} from "@/src/display/Paragraphs";
import { petShortField } from "@/src/display/PetDisplay";
import type { Effect } from "@/src/design/Sections";
import {
	amountEffect, gainEffect, presentEffects
} from "@/src/display/OutcomeEffects";
import { i18n } from "@/src/translations/i18n";

type EclipseDetails = Extract<SkyEventDetails, { type: typeof SKY_EVENT_TYPES.ECLIPSE }>;

/** The sky is never told more than a few days ahead: the day of the week and the hour are enough to come back in time. */
function skyMoment(timestamp: number): string {
	return new Intl.DateTimeFormat(i18n.language, {
		weekday: "long", hour: "2-digit", minute: "2-digit"
	}).format(timestamp);
}

function skyHour(timestamp: number): string {
	return new Intl.DateTimeFormat(i18n.language, { timeStyle: "short" }).format(timestamp);
}

/** The moment to remember of an event: the closest pass of a grazer, the peak of an eclipse, else its beginning. */
function keyMoment({
	startDate, details
}: SkyEventView): number {
	switch (details.type) {
		case SKY_EVENT_TYPES.GRAZER:
			return details.asteroid.closeApproach;
		case SKY_EVENT_TYPES.ECLIPSE:
			return details.peak;
		default:
			return startDate;
	}
}

export function asteroidParams(asteroid: SkyAsteroid): Record<string, unknown> {
	return {
		name: asteroid.name, size: i18n.t(`smallEvents:space.sizes.${asteroid.size}`), distance: asteroid.distanceLunar
	};
}

export function roadParams(road: {
	startMapId: number; endMapId: number;
}): Record<string, unknown> {
	return {
		startMap: i18n.t(`models:map_locations.${road.startMapId}.name`), endMap: i18n.t(`models:map_locations.${road.endMapId}.name`)
	};
}

/** Which text tells an eclipse: a penumbral one of the Moon only veils it. */
function eclipseContext({
	body, kind
}: EclipseDetails): string {
	return body === ECLIPSE_BODIES.MOON && kind === ECLIPSE_KINDS.PENUMBRAL ? `${body}_${kind}` : body;
}

/** What each kind of event adds to its line of the agenda. */
function agendaParams(event: SkyEventView): Record<string, unknown> {
	const { details } = event;
	switch (details.type) {
		case SKY_EVENT_TYPES.RENDEZVOUS:
		case SKY_EVENT_TYPES.GRAZER:
			return {
				name: details.asteroid.name, end: skyHour(event.endDate)
			};
		case SKY_EVENT_TYPES.ECLIPSE:
			return { context: eclipseContext(details) };
		case SKY_EVENT_TYPES.AURORA:
			return { zone: i18n.t(`smallEvents:space.auroraZones.${details.band}`) };
		default:
			return {};
	}
}

/** What the astronomer expects of the next days, one line for each event. */
/** The night's own events are still told once started: their time would read as a day gone by. */
function isUnderWay(event: SkyEventView): boolean {
	const now = Date.now();
	return event.startDate <= now && now < event.endDate;
}

export function skyAgenda(agenda: readonly SkyEventView[]): string {
	return agenda.length === 0
		? i18n.t("smallEvents:space.agendaEmpty")
		: joinLines([
			i18n.t("smallEvents:space.agendaTitle"),
			...agenda.map(event => i18n.t(`smallEvents:space.agenda.${event.details.type}`, {
				time: isUnderWay(event) ? i18n.t("app:adventure.skyNow") : skyMoment(keyMoment(event)), ...agendaParams(event)
			}))
		]);
}

export function craterLoot(loot: readonly MaterialQuantity[]): string {
	return joinLines(loot.map(({
		materialId, quantity
	}) => i18n.t("smallEvents:crater.loot", {
		emote: AppIcons.getIconOrNull(`materials.${materialId}`) ?? "", name: i18n.t(`models:materials.${materialId}`), quantity
	})));
}

/** Reward of the steps of the sky notebook, with its badge at the last one. */
export function skyQuestReward(reward: SkyReward | undefined): string | undefined {
	return reward && joinLines([
		i18n.t("commands:sky.questReward", {
			money: reward.money, experience: reward.experience
		}),
		reward.badge && i18n.t("commands:sky.badge")
	]);
}

/** What the sky paid, the observation and the steps of the notebook it completed counted together. */
export function skyRewardEffects(...rewards: (SkyReward | undefined)[]): Effect[] {
	const total = (field: "money" | "experience"): number => rewards.reduce((sum, reward) => sum + (reward?.[field] ?? 0), 0);
	return presentEffects([
		amountEffect(i18n.t("app:adventure.event.fields.money"), total("money"), { gain: "money" }),
		amountEffect(i18n.t("app:adventure.event.fields.experience"), total("experience"), { gain: "xp" }),
		rewards.some(reward => reward?.badge) ? gainEffect(i18n.t("app:adventure.choiceResults.fields.badge"), i18n.t("app:common.yes")) : null
	]);
}

/** Each body is only seen when it is up, the Sun by day and the Moon by night: the other eclipses are followed through figures. */
function observedEclipse(eclipse: EclipseDetails, isNight: boolean): string {
	const hidden = (eclipse.body === ECLIPSE_BODIES.SUN) === isNight;
	return i18n.t("commands:sky.eclipse", { context: hidden ? `${eclipse.body}_${isNight ? "night" : "day"}` : eclipseContext(eclipse) });
}

function observedEvent({ details }: SkyEventView, isNight: boolean): string {
	switch (details.type) {
		case SKY_EVENT_TYPES.RENDEZVOUS:
		case SKY_EVENT_TYPES.GRAZER:
			return i18n.t(`commands:sky.${details.type}`, asteroidParams(details.asteroid)) + (details.asteroid.hazardous ? i18n.t("commands:sky.hazardous") : "");
		case SKY_EVENT_TYPES.ECLIPSE:
			return observedEclipse(details, isNight);
		default:
			return i18n.t(`commands:sky.${details.type}`);
	}
}

/** Which text tells what an aurora did to the pet watching it, the new colors being told by its sex. */
function auroraPetKey({
	pet, becameIridescent, away
}: NonNullable<SkyObservation["auroraPet"]>): string {
	if (away) {
		return "auroraPet_away";
	}
	if (becameIridescent) {
		return "auroraPet_new";
	}
	return pet.iridescent ? "auroraPet_already" : "auroraPet_none";
}

function auroraPetStory(auroraPet: SkyObservation["auroraPet"]): string | null {
	if (!auroraPet) {
		return null;
	}
	const { pet } = auroraPet;
	return i18n.t(`commands:sky.${auroraPetKey(auroraPet)}`, {
		pet: petShortField({
			typeId: pet.petTypeId, sex: pet.petSex, ...pet.petNickname ? { nickname: pet.petNickname } : {}
		}),
		...auroraPet.becameIridescent ? { context: pet.petSex } : {}
	});
}

/** A true sentence about the sky when nothing new is in it. */
function quietSky({
	moonPhase, isNight
}: SkyObserveRes): string {
	return i18n.t("commands:sky.idle", {
		moon: i18n.t(`commands:sky.moonPhases.${moonPhase}`), daytime: i18n.t(`commands:sky.${isNight ? "night" : "day"}`)
	});
}

function nextRendezvousStory(event: SkyEventView | undefined): string | null {
	return event && "asteroid" in event.details
		? i18n.t("commands:sky.nextRendezvous", {
			name: event.details.asteroid.name, time: skyMoment(keyMoment(event)), end: skyHour(event.endDate)
		})
		: null;
}

/** What the player sees through the telescope; what it pays is shown apart, as for any other event. */
export function skyStory(sky: SkyObserveRes): string {
	if (!sky.hasTelescope) {
		return i18n.t("commands:sky.noTelescope");
	}
	const { observation } = sky;
	return joinParagraphs([
		observation ? observedEvent(observation.event, sky.isNight) : quietSky(sky),
		auroraPetStory(observation?.auroraPet),
		skyQuestReward(observation?.questReward),
		nextRendezvousStory(sky.nextRendezvous)
	]);
}

const OBSERVED_ICONS: Partial<Record<SkyEventDetails["type"], string>> = {
	[SKY_EVENT_TYPES.RENDEZVOUS]: "sky.asteroid",
	[SKY_EVENT_TYPES.GRAZER]: "sky.grazer",
	[SKY_EVENT_TYPES.FULL_MOON]: "sky.fullMoon",
	[SKY_EVENT_TYPES.ECLIPSE]: "sky.eclipse",
	[SKY_EVENT_TYPES.AURORA]: "sky.aurora"
};

/** What the telescope is pointed at, the Moon as it is tonight when nothing new shows up. */
export function skyIcon(sky: SkyObserveRes): string {
	const observed = sky.observation && OBSERVED_ICONS[sky.observation.event.details.type];
	return AppIcons.getIconOrNull(observed ?? `sky.moonPhases.${sky.moonPhase}`) ?? AppIcons.getIcon("other.telescope");
}
