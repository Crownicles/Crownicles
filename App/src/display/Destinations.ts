import {
	REPORT_COLLECTOR_REACTION_KINDS, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import { i18n } from "@/src/translations/i18n";

type DestinationReaction = Extract<ReactionCollectorReaction, { type: typeof REPORT_COLLECTOR_REACTION_KINDS.DESTINATION }>;

export function isDestinationReaction(reaction: ReactionCollectorReaction): reaction is DestinationReaction {
	return reaction.type === REPORT_COLLECTOR_REACTION_KINDS.DESTINATION;
}

export function destinationName(destination: DestinationReaction["data"]): string {
	return i18n.t(`models:map_locations.${destination.mapId}.name`);
}

export function destinationDuration(destination: DestinationReaction["data"]): string {
	return destination.tripDurationMinutes === undefined
		? i18n.t("app:collector.descriptions.unknownDuration")
		: formatDurationMinutes(destination.tripDurationMinutes);
}
