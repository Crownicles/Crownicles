import {
	CommandMapDisplayRes, CommandMapPacketReq
} from "../../../../Lib/src/packets/commands/CommandMapPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import { MapLocation } from "../../data/MapLocation";
import { Language } from "../../../../Lib/src/Language";
import { MapLinkDataController } from "../../data/MapLink";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { Maps } from "../../core/maps/Maps";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import { MissionsController } from "../../core/missions/MissionsController";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

type MapImage = {
	name: string;
	fallback?: string;
	forced: boolean;
};

function destinationImage(destination: MapLocation, language: Language): MapImage {
	return {
		name: `${language}_${destination.id}_`,
		fallback: `en_${destination.id}_`,
		forced: false
	};
}

/**
 * Picture of the road the player travels on, named after its two ends in increasing order
 */
function roadImage(departure: MapLocation, destination: MapLocation, language: Language): MapImage {
	// The roads leaving the king's castle have no picture of their own: show the city the newcomer is heading to
	if (departure.id === MapConstants.LOCATIONS_IDS.RECEPTION_ROOM) {
		return destinationImage(destination, language);
	}
	const [firstEnd, secondEnd] = destination.id < departure.id ? [destination.id, departure.id] : [departure.id, destination.id];
	return {
		name: `${language}_${firstEnd}_${secondEnd}_`,
		fallback: `en_${firstEnd}_${secondEnd}_`,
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

	if (!hasArrived && mapLink.forcedImage) {
		return {
			name: departure.attribute === MapConstants.MAP_ATTRIBUTES.HAUNTED ? `${mapLink.forcedImage}_${language}` : mapLink.forcedImage,
			forced: true
		};
	}

	if (hasArrived) {
		return {
			name: mapLink.forcedImage && departure.attribute === MapConstants.MAP_ATTRIBUTES.HAUNTED
				? `${mapLink.forcedImage}_${language}`
				: `${language}_${destination.id}_`,

			fallback: mapLink.forcedImage ? undefined : `en_${destination.id}_`,
			forced: Boolean(destination.forcedImage)
		};
	}

	return roadImage(departure, destination, language);
}

export class MapCommand {
	@commandRequires(CommandMapPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandMapPacketReq): Promise<void> {
		const hasArrived = Maps.isArrived(player, new Date());
		const destinationMap = player.getDestination()!;

		const mapInformation = getMapInformation(player, destinationMap, hasArrived, packet.language);

		response.push(makePacket(CommandMapDisplayRes, {
			mapId: destinationMap.id,
			mapLink: mapInformation,
			mapType: destinationMap.type,
			hasArrived
		}));

		await MissionsController.update(player, response, { missionId: "commandMap" });
	}
}
