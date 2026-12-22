import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	ASTEROID_SIZES, SKY_EVENT_TYPES
} from "../../../Lib/src/constants/SkyConstants";
import {
	SkyAsteroid, SkyCraterLoot, SkyEventView, SkyFireball, SkyReward
} from "../../../Lib/src/types/SkyEvent";
import {
	dateDisplay, printTimeBeforeDate
} from "../../../Lib/src/utils/TimeUtils";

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

	static getRoadParams(fireball: SkyFireball, lng: Language): {
		startMap: string; endMap: string;
	} {
		return {
			startMap: SkyDisplayUtils.getMapName(fireball.startMapId, lng),
			endMap: SkyDisplayUtils.getMapName(fireball.endMapId, lng)
		};
	}

	/**
	 * Date of a moment of the sky, with the time left before it
	 */
	static getTime(timestamp: number): string {
		return `${dateDisplay(new Date(timestamp))} (${printTimeBeforeDate(timestamp)})`;
	}

	/**
	 * Line of the agenda of the astronomer about one event
	 */
	static formatAgendaEntry(event: SkyEventView, lng: Language): string {
		const time = SkyDisplayUtils.getTime(event.startDate);
		const details = event.details;
		switch (details.type) {
			case SKY_EVENT_TYPES.RENDEZVOUS:
			case SKY_EVENT_TYPES.GRAZER:
				return i18n.t(`smallEvents:space.agenda.${details.type}`, {
					lng, time, name: details.asteroid.name
				});
			case SKY_EVENT_TYPES.ECLIPSE:
				return i18n.t("smallEvents:space.agenda.eclipse", {
					lng, time, context: details.body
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
		return loot.map(({
			materialId, quantity
		}) => i18n.t("smallEvents:crater.loot", {
			lng,
			emote: CrowniclesIcons.materials[materialId] ?? CrowniclesIcons.inventory.stock,
			name: i18n.t(`models:materials.${materialId}`, { lng }),
			quantity
		})).join("\n");
	}

	/**
	 * Reward of the steps of the sky notebook, with its badge at the last one
	 */
	static formatQuestReward(reward: SkyReward, lng: Language): string {
		const line = i18n.t("commands:sky.questReward", {
			lng, money: reward.money, experience: reward.experience
		});
		return reward.badge ? `${line}\n${i18n.t("commands:sky.badge", { lng })}` : line;
	}
}
