import {
	ASTEROID_SIZES, SKY_EVENT_TYPES
} from "../../../../Lib/src/constants/SkyConstants";
import {
	SkyAsteroid as LibSkyAsteroid, SkyEventDetails as LibSkyEventDetails, SkyEventView as LibSkyEventView
} from "../../../../Lib/src/types/SkyEvent";
import {
	SkyAsteroid, SkyEventDetails, SkyEventView
} from "../../../../WsPackets/src/objects/Sky";

export function skyAsteroid({
	diameterMeters, ...asteroid
}: LibSkyAsteroid): SkyAsteroid {
	const size = ASTEROID_SIZES.find(candidate => diameterMeters < candidate.maxDiameterMeters) ?? ASTEROID_SIZES[ASTEROID_SIZES.length - 1];
	return {
		...asteroid, size: size.id
	};
}

/** Only what is told of each event travels: its measures stay on the server. */
function skyEventDetails(details: LibSkyEventDetails): SkyEventDetails {
	switch (details.type) {
		case SKY_EVENT_TYPES.DAY_OBJECT:
		case SKY_EVENT_TYPES.RENDEZVOUS:
		case SKY_EVENT_TYPES.GRAZER:
			return {
				type: details.type, asteroid: skyAsteroid(details.asteroid)
			};
		case SKY_EVENT_TYPES.FIREBALL:
			return {
				type: details.type, startMapId: details.startMapId, endMapId: details.endMapId
			};
		case SKY_EVENT_TYPES.ECLIPSE:
			return {
				type: details.type, body: details.body, kind: details.kind, peak: details.peak
			};
		case SKY_EVENT_TYPES.AURORA:
			return {
				type: details.type, band: details.band
			};
		default:
			return { type: details.type };
	}
}

export function skyEventView(event: LibSkyEventView): SkyEventView {
	return {
		startDate: event.startDate, endDate: event.endDate, details: skyEventDetails(event.details)
	};
}
