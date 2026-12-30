import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandReportChooseDestinationRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { Player } from "../database/game/models/Player";
import { MapLink } from "../../data/MapLink";
import {
	onDestinationChosenUnderLock, runUnderAlterationsLock
} from "../alterations/PlayerAlterations";

/**
 * The destination an affection of the player draws at random instead of letting it choose
 */
export type AffectionDestination = {
	mapId: number;
	affectionId: string;
};

/**
 * Draw the destination of a player whose affection draws it at random. Null when the player chooses: no such affection,
 * or a link forced by an outcome
 * @param player
 * @param forcedLink
 * @param destinationMaps - The destinations the player could choose
 */
export function drawAffectionDestination(player: Player, forcedLink: MapLink | null, destinationMaps: number[]): AffectionDestination | null {
	const affection = forcedLink ? null : player.getAffection();
	if (!affection || !player.getAffectionEffects()?.randomDestination) {
		return null;
	}
	return {
		mapId: RandomUtils.crowniclesRandom.pick(destinationMaps),
		affectionId: affection.id
	};
}

/**
 * The fields of the chosen destination telling which affection drew it, if any
 * @param affectionId
 */
export function affectionDestinationFields(affectionId?: string): Pick<CommandReportChooseDestinationRes, "randomDestinationAffectionId"> {
	return affectionId ? { randomDestinationAffectionId: affectionId } : {};
}

/**
 * Once the destination drawn, the affection has played
 * @param player
 * @param response
 */
export async function onAffectionDestinationChosen(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await runUnderAlterationsLock(player, lockedPlayer => onDestinationChosenUnderLock(lockedPlayer, {
		response,
		notify: true
	}));
}
