import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	ASTEROID_SIZES, ECLIPSE_BODIES, ECLIPSE_KINDS, EclipseBody, EclipseKind, SKY_EVENT_TYPES
} from "../../../Lib/src/constants/SkyConstants";
import {
	SkyAsteroid, SkyCraterLoot, SkyEventView, SkyReward, SkyRoad
} from "../../../Lib/src/types/SkyEvent";
import {
	dateDisplay, millisecondsToSeconds, printTimeBeforeDate
} from "../../../Lib/src/utils/TimeUtils";
import { asMilliseconds } from "../../../Lib/src/types/TimeTypes";
import { StringUtils } from "./StringUtils";

type EclipseContext = EclipseBody | `${typeof ECLIPSE_BODIES.MOON}_${typeof ECLIPSE_KINDS.PENUMBRAL}`;

type AsteroidParams = {
	name: string;
	size: string;
	distance: number;
};

export abstract class SkyDisplayUtils {
	static getAsteroidParams(asteroid: SkyAsteroid, lng: Language): AsteroidParams {
		const size = ASTEROID_SIZES.find(candidate => asteroid.diameterMeters < candidate.maxDiameterMeters)
			?? ASTEROID_SIZES[ASTEROID_SIZES.length - 1];
		return {
			name: asteroid.name,
			size: i18n.t(`smallEvents:space.sizes.${size.id}`, { lng }),
			distance: asteroid.distanceLunar
		};
	}

	static getMapName(mapId: number, lng: Language): string {
		return i18n.t(`models:map_locations.${mapId}.name`, { lng });
	}

	static getRoadParams(road: SkyRoad, lng: Language): {
		startMap: string; endMap: string;
	} {
		return {
			startMap: SkyDisplayUtils.getMapName(road.startMapId, lng),
			endMap: SkyDisplayUtils.getMapName(road.endMapId, lng)
		};
	}

	/**
	 * Date of a moment of the sky, with the time left before it
	 */
	static getTime(timestamp: number): string {
		return `${dateDisplay(new Date(timestamp))} (${printTimeBeforeDate(timestamp)})`;
	}

	/**
	 * The moment to remember of an event: the closest pass of a grazer, the peak of an eclipse, else its beginning
	 */
	static getKeyMoment(event: SkyEventView): number {
		switch (event.details.type) {
			case SKY_EVENT_TYPES.GRAZER:
				return event.details.asteroid.closeApproach;
			case SKY_EVENT_TYPES.ECLIPSE:
				return event.details.peak;
			default:
				return event.startDate;
		}
	}

	/**
	 * Hour a phenomenon can be seen until
	 */
	static getEnd(event: SkyEventView): string {
		return `<t:${Math.floor(millisecondsToSeconds(asMilliseconds(event.endDate)))}:t>`;
	}

	/**
	 * Which text tells an eclipse: a penumbral one of the Moon only veils it
	 */
	static getEclipseContext(eclipse: {
		body: EclipseBody; kind: EclipseKind;
	}): EclipseContext {
		return eclipse.body === ECLIPSE_BODIES.MOON && eclipse.kind === ECLIPSE_KINDS.PENUMBRAL
			? `${ECLIPSE_BODIES.MOON}_${ECLIPSE_KINDS.PENUMBRAL}`
			: eclipse.body;
	}

	/**
	 * Line of the agenda of the astronomer about one event
	 */
	static formatAgendaEntry(event: SkyEventView, lng: Language): string {
		const time = SkyDisplayUtils.getTime(SkyDisplayUtils.getKeyMoment(event));
		const end = SkyDisplayUtils.getEnd(event);
		const details = event.details;
		switch (details.type) {
			case SKY_EVENT_TYPES.RENDEZVOUS:
			case SKY_EVENT_TYPES.GRAZER:
				return i18n.t(`smallEvents:space.agenda.${details.type}`, {
					lng, time, end, name: details.asteroid.name
				});
			case SKY_EVENT_TYPES.ECLIPSE:
				return i18n.t("smallEvents:space.agenda.eclipse", {
					lng, time, context: SkyDisplayUtils.getEclipseContext(details)
				});
			case SKY_EVENT_TYPES.AURORA:
				return i18n.t("smallEvents:space.agenda.aurora", {
					lng, time, zone: i18n.t(`smallEvents:space.auroraZones.${details.band}`, { lng })
				});
			default:
				return i18n.t(`smallEvents:space.agenda.${details.type}`, {
					lng, time
				});
		}
	}

	static formatLoot(loot: SkyCraterLoot, lng: Language): string {
		return StringUtils.joinLines(loot.map(({
			materialId, quantity
		}) => i18n.t("smallEvents:crater.loot", {
			lng,
			emote: CrowniclesIcons.materials[materialId] ?? CrowniclesIcons.inventory.stock,
			name: i18n.t(`models:materials.${materialId}`, { lng }),
			quantity
		})));
	}

	/**
	 * Reward of the steps of the sky notebook, with its badge at the last one
	 */
	static formatQuestReward(reward: SkyReward, lng: Language): string {
		const line = i18n.t("commands:sky.questReward", {
			lng, money: reward.money, experience: reward.experience
		});
		return StringUtils.joinLines([line, reward.badge && i18n.t("commands:sky.badge", { lng })]);
	}
}
