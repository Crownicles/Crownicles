import {
	CommandMapDisplayRes, CommandMapPacketReq
} from "../../../../Lib/src/packets/commands/CommandMapPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import { MapLocation } from "../../data/MapLocation";
import {
	LANGUAGE, Language
} from "../../../../Lib/src/Language";
import {
	MapLink, MapLinkDataController
} from "../../data/MapLink";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { Maps } from "../../core/maps/Maps";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import { MissionsController } from "../../core/missions/MissionsController";
import { CityDataController } from "../../data/City";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

/** What holds a player at the place they reached: its event, then the choice of the next road */
const ARRIVAL_REASONS = [
	BlockingConstants.REASONS.REPORT,
	BlockingConstants.REASONS.CHOOSE_DESTINATION
] as const;

type MapImage = {
	name: string;
	fallback?: string;
	forced: boolean;
};

/**
 * The language of the pictures shown to a player: a picture missing in theirs would leave the map empty
 * @param language
 */
function pictureLanguage(language: Language): Language {
	return MapConstants.PICTURE_LANGUAGES.includes(language) ? language : LANGUAGE.ENGLISH;
}

function destinationImage(destination: MapLocation, language: Language): MapImage {
	return {
		name: `${language}_${destination.id}_`,
		fallback: `en_${destination.id}_`,
		forced: false
	};
}

function arrivedImage(mapLink: MapLink, departure: MapLocation, destination: MapLocation, language: Language): MapImage {
	// Forced pictures live in maps/, not among the cursor maps: they must be flagged as forced to be found.
	if (mapLink.forcedImage && departure.attribute === MapConstants.MAP_ATTRIBUTES.HAUNTED) {
		return {
			name: `${mapLink.forcedImage}_${MapConstants.HAUNTED_PICTURE_LANGUAGE}`,
			forced: true
		};
	}
	if (destination.forcedImage) {
		return {
			name: destination.forcedImage,
			forced: true
		};
	}
	return destinationImage(destination, language);
}

function roadImage(mapLink: MapLink, departure: MapLocation, destination: MapLocation, language: Language): MapImage {
	if (mapLink.forcedImage) {
		return {
			name: departure.attribute === MapConstants.MAP_ATTRIBUTES.HAUNTED ? `${mapLink.forcedImage}_${MapConstants.HAUNTED_PICTURE_LANGUAGE}` : mapLink.forcedImage,
			forced: true
		};
	}

	// The road out of the reception room has no picture of its own: it shows where it leads.
	if (departure.id === MapConstants.LOCATIONS_IDS.RECEPTION_ROOM) {
		return destinationImage(destination, language);
	}

	const [first, second] = destination.id < departure.id ? [destination.id, departure.id] : [departure.id, destination.id];
	return {
		name: `${language}_${first}_${second}_`,
		fallback: `en_${first}_${second}_`,
		forced: false
	};
}

/**
 * Get the map information for the player
 * @param player
 * @param destination
 * @param hasArrived
 * @param language
 */
function getMapInformation(player: Player, destination: MapLocation, hasArrived: boolean, language: Language): MapImage {
	const mapLink = MapLinkDataController.instance.getById(player.mapLinkId);
	const departure = player.getPreviousMap();
	if (!mapLink || !departure) {
		return destinationImage(destination, language);
	}
	return hasArrived ? arrivedImage(mapLink, departure, destination, language) : roadImage(mapLink, departure, destination, language);
}

/**
 * The arrival event restarts the clock on the finished link: until it is answered and the next road chosen, the player still stands at its end
 * @param player
 */
function isStandingAtArrival(player: Player): boolean {
	return ARRIVAL_REASONS.some(reason => BlockingUtils.isPlayerBlockedWithReason(player.keycloakId, reason));
}

export class MapCommand {
	@commandRequires(CommandMapPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandMapPacketReq): Promise<void> {
		const hasArrived = Maps.isArrived(player, new Date()) || isStandingAtArrival(player);
		const destinationMap = player.getDestination()!;

		const mapInformation = getMapInformation(player, destinationMap, hasArrived, pictureLanguage(packet.language));

		response.push(makePacket(CommandMapDisplayRes, {
			cities: CityDataController.instance.getAllValues().filter(city => city.maps.length > 0)
				.map(city => ({
					id: city.id, mapLocationId: city.maps[0], services: city.services, shops: city.shops ?? []
				})),
			mapId: destinationMap.id,
			mapLink: mapInformation,
			mapType: destinationMap.type,
			hasArrived
		}));

		await MissionsController.update(player, response, { missionId: "commandMap" });
	}
}
