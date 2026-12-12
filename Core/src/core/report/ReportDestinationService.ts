import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportChooseDestinationRes,
	CommandReportStayInCity
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { Player } from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import {
	MapLink, MapLinkDataController
} from "../../data/MapLink";
import { MapLocationDataController } from "../../data/MapLocation";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import {
	ReactionCollectorChooseDestination,
	ReactionCollectorChooseDestinationReaction,
	ReactionCollectorStayInCityReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import { MapCache } from "../maps/MapCache";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { PlayersConstants } from "../../../../Lib/src/constants/PlayersConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { CityDataController } from "../../data/City";
import { withLockedPlayerSafe } from "../utils/withLockedPlayerSafe";
import {
	cityStayScoreFields, enterCity
} from "./ReportCityStayScoreService";
import {
	onDestinationChosenUnderLock, runUnderAlterationsLock
} from "../alterations/PlayerAlterations";

type ChosenDestination = {
	mapLink: MapLink;
	mapTypeId: string;
	tripDuration: number;
	isGoingBack?: boolean;
	cityStayScore?: number;
	randomDestinationAffectionId?: string;
};

type AutomaticDestinationChoice = {
	forcedLink: MapLink | null;
	destinationMaps: number[];
	cityStayScore?: number;

	// The affection drawing the destination at random, if any
	randomDestinationAffectionId?: string;
};

type DestinationCollectorOptions = {
	destinationMaps: number[];
	mainPacket: boolean;
	stayInCityAllowed: boolean;
	cityStayScore?: number;
};

const DESTINATION_TRAVEL_RETRY_DELAY_MS = 250;

type MariaDbConnectionSetupError = {
	code?: unknown;
	sql?: unknown;
};

type SequelizeConnectionSetupError = Error & {
	parent?: MariaDbConnectionSetupError;
	original?: MariaDbConnectionSetupError;
};

/**
 * `ER_CONNECTION_TIMEOUT` happens while the driver is establishing a socket,
 * before an SQL statement is sent. Retrying this specific error is therefore
 * safe; broader connection failures may have an ambiguous write outcome.
 */
function isRetryableConnectionSetupTimeout(error: unknown): boolean {
	if (!(error instanceof Error) || error.name !== "SequelizeConnectionError") {
		return false;
	}

	const sequelizeError = error as SequelizeConnectionSetupError;
	const driverErrors = [sequelizeError.parent, sequelizeError.original];
	return driverErrors.some(driverError => driverError?.code === "ER_CONNECTION_TIMEOUT" && driverError.sql === null);
}

async function startDestinationTravel(player: Player, newLink: MapLink, time: number): Promise<void> {
	try {
		await Maps.startTravel(player, newLink, time);
	}
	catch (error) {
		if (!isRetryableConnectionSetupTimeout(error)) {
			throw error;
		}

		if (CrowniclesLogger.isInitialized()) {
			CrowniclesLogger.warn(`chooseDestination: retrying travel persistence after a transient database connection timeout for player ${player.id}`);
		}
		await new Promise(resolve => setTimeout(resolve, DESTINATION_TRAVEL_RETRY_DELAY_MS));
		await Maps.startTravel(player, newLink, time);
	}
}

/**
 * Add the appropriate destination response packet (city or regular) to the response
 */
function addDestinationResToResponse(response: CrowniclesPacket[], destination: ChosenDestination): void {
	response.push(makePacket(CommandReportChooseDestinationRes, {
		mapId: destination.mapLink.endMap,
		mapTypeId: destination.mapTypeId,
		tripDuration: destination.tripDuration,
		...destination.isGoingBack ? { isGoingBack: true } : {},
		...cityStayScoreFields(destination.cityStayScore),
		...destination.randomDestinationAffectionId ? { randomDestinationAffectionId: destination.randomDestinationAffectionId } : {}
	}));
}

/**
 * Automatically chooses a destination at random / based on the forced link
 */
async function automaticChooseDestination(player: Player, response: CrowniclesPacket[], choice: AutomaticDestinationChoice): Promise<void> {
	const {
		forcedLink, destinationMaps, cityStayScore, randomDestinationAffectionId
	} = choice;
	let newLink: MapLink | undefined;
	if (forcedLink && forcedLink.id !== -1) {
		newLink = forcedLink;
	}
	else {
		newLink = MapLinkDataController.instance.getLinkByLocations(player.getDestinationId()!, destinationMaps[0]);
	}
	if (!newLink) {
		CrowniclesLogger.error(`No map link found for automatic destination from ${player.getDestinationId()} to ${destinationMaps[0]}`);
		return;
	}
	const endMap = MapLocationDataController.instance.getById(newLink.endMap);
	if (!endMap) {
		CrowniclesLogger.error(`No map location found for mapId ${newLink.endMap}`);
		return;
	}

	// Read before starting the travel: `startTravel` makes the current destination become the previous map.
	const isGoingBack = newLink.endMap === player.getPreviousMapId();

	await startDestinationTravel(player, newLink, Date.now());
	addDestinationResToResponse(response, {
		mapLink: newLink,
		mapTypeId: endMap.type,
		tripDuration: newLink.tripDuration ?? 0,
		isGoingBack,
		cityStayScore,
		randomDestinationAffectionId
	});
}

/**
 * A player whose affection draws the destination at random goes to one of the destinations without choosing, then the
 * affection has played
 */
async function chooseRandomDestinationOfAffection(
	player: Player,
	response: CrowniclesPacket[],
	choice: Required<Pick<AutomaticDestinationChoice, "destinationMaps" | "randomDestinationAffectionId">> & Pick<AutomaticDestinationChoice, "cityStayScore">
): Promise<void> {
	await automaticChooseDestination(player, response, {
		...choice,
		forcedLink: null,
		destinationMaps: [RandomUtils.crowniclesRandom.pick(choice.destinationMaps)]
	});
	await runUnderAlterationsLock(player, lockedPlayer => onDestinationChosenUnderLock(lockedPlayer, {
		response,
		notify: true
	}));
}

/**
 * Build the map reaction options for the destination collector
 */
function buildMapReactions(player: Player, destinationMaps: number[]): ReactionCollectorChooseDestinationReaction[] {
	return destinationMaps.map(mapId => {
		const mapLink = MapLinkDataController.instance.getLinkByLocations(player.getDestinationId()!, mapId);
		const mapLocation = MapLocationDataController.instance.getById(mapId);
		if (!mapLink || !mapLocation) {
			throw new Error(`No map link or location found for destination ${player.getDestinationId()} -> ${mapId}`);
		}
		const isPveMap = MapCache.allPveMapLinks.includes(mapLink.id);

		return {
			mapId,
			mapTypeId: mapLocation.type,
			tripDuration: isPveMap || RandomUtils.crowniclesRandom.bool() ? mapLink.tripDuration : undefined,
			biomes: mapLocation.biomes
		};
	});
}

/**
 * Persist the "stay in city" choice: the player defers the destination choice and
 * will be shown the city menu on the next reports until they explicitly leave.
 */
async function applyStayInCity(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerSafe(player, "chooseDestination.stayInCity", async lockedPlayer => {
		const now = new Date();
		enterCity(lockedPlayer, now);
		lockedPlayer.lastActivityAt = now;

		// Become stationary on the city map location: no active travel left on the map link.
		lockedPlayer.startTravelDate = new Date(PlayersConstants.PLAYER_DEFAULT_VALUES.START_TRAVEL_DATE);
		await lockedPlayer.save();
	});
	response.push(makePacket(CommandReportStayInCity, {}));
}

/**
 * Create and send the destination choice collector to the player
 */
function sendDestinationCollector(
	context: PacketContext,
	player: Player,
	response: CrowniclesPacket[],
	options: DestinationCollectorOptions
): void {
	const {
		destinationMaps, mainPacket, stayInCityAllowed, cityStayScore
	} = options;
	const mapReactions = buildMapReactions(player, destinationMaps);
	const collector = new ReactionCollectorChooseDestination(mapReactions, stayInCityAllowed);

	const endCallback: EndCallback = async (collector, response) => {
		try {
			const firstReaction = collector.getFirstReaction();

			// Doing nothing (timeout) or explicitly choosing it defaults to staying in the city when that option is offered.
			const staysInCity = stayInCityAllowed
				&& (!firstReaction || firstReaction.reaction.type === ReactionCollectorStayInCityReaction.name);
			if (staysInCity) {
				await applyStayInCity(player, response);
				return;
			}

			const mapId = firstReaction
				? (firstReaction.reaction.data as ReactionCollectorChooseDestinationReaction).mapId
				: RandomUtils.crowniclesRandom.pick(mapReactions).mapId;
			const newLink = MapLinkDataController.instance.getLinkByLocations(player.getDestinationId()!, mapId);
			const endMap = MapLocationDataController.instance.getById(mapId);
			if (!newLink || !endMap) {
				CrowniclesLogger.error(`No map link or location found for chosen destination ${player.getDestinationId()} -> ${mapId}`);
				return;
			}

			await startDestinationTravel(player, newLink, Date.now());

			addDestinationResToResponse(response, {
				mapLink: newLink,
				mapTypeId: endMap.type,
				tripDuration: newLink.tripDuration ?? 0,
				cityStayScore
			});
		}
		finally {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.CHOOSE_DESTINATION);
		}
	};

	const packet = new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			mainPacket,
			time: Math.min(Constants.MESSAGES.COLLECTOR_TIME, player.effectRemainingTime() || Constants.MESSAGES.COLLECTOR_TIME)
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.CHOOSE_DESTINATION)
		.build();

	response.push(packet);
}

/**
 * Whether the player can defer the destination choice and stay in the city.
 * Only possible when standing on a city map location and not forcibly teleported.
 */
export function canStayInCity(player: Player, forcedLink: MapLink | null, allowStayInCity: boolean): boolean {
	return allowStayInCity
		&& !forcedLink
		&& Boolean(CityDataController.instance.getCityByMapId(player.getDestinationId()!));
}

/**
 * Whether the player must stay in the city directly, skipping the destination menu.
 * Only when the outcome requests it, the player is on a city and is not forcibly teleported.
 */
export function mustForceStayInCity(player: Player, forcedLink: MapLink | null, forceStayInCity: boolean): boolean {
	return forceStayInCity
		&& !forcedLink
		&& Boolean(CityDataController.instance.getCityByMapId(player.getDestinationId()!));
}

/**
 * Whether the destination can be chosen automatically (no collector shown to the player).
 */
export function canAutoChooseDestination(player: Player, forcedLink: MapLink | null, destinationMaps: number[], stayInCityAllowed: boolean): boolean {
	return !stayInCityAllowed
		&& (!Maps.isOnPveIsland(player) || destinationMaps.length === 1)
		&& Boolean(forcedLink || (destinationMaps.length === 1 && player.mapLinkId !== Constants.BEGINNING.LAST_MAP_LINK));
}

/**
 * Sends a message so that the player can choose where to go
 */
export async function chooseDestination(
	context: PacketContext,
	player: Player,
	forcedLink: MapLink | null,
	response: CrowniclesPacket[],
	options: {
		mainPacket?: boolean;
		allowStayInCity?: boolean;
		forceStayInCity?: boolean;

		/**
		 * Points credited for the stay in the city the player is leaving, shown with the chosen destination
		 */
		cityStayScore?: number;
	} = {}
): Promise<void> {
	const {
		mainPacket = true, allowStayInCity = true, forceStayInCity = false, cityStayScore
	} = options;
	await PlayerSmallEvents.removeSmallEventsOfPlayer(player.id);

	// The outcome text already committed the player to staying in the city: enter it directly without the destination menu.
	if (mustForceStayInCity(player, forcedLink, forceStayInCity)) {
		await applyStayInCity(player, response);
		return;
	}

	const destinationMaps = Maps.getNextPlayerAvailableMaps(player);

	if (destinationMaps.length === 0) {
		CrowniclesLogger.error(`Player ${player.id} hasn't any destination map (current map: ${player.getDestinationId()})`);
		return;
	}

	const randomDestinationAffection = forcedLink ? null : player.getAffection();
	if (randomDestinationAffection && player.getAffectionEffects()?.randomDestination) {
		await chooseRandomDestinationOfAffection(player, response, {
			destinationMaps,
			cityStayScore,
			randomDestinationAffectionId: randomDestinationAffection.id
		});
		return;
	}

	const stayInCityAllowed = canStayInCity(player, forcedLink, allowStayInCity);

	if (canAutoChooseDestination(player, forcedLink, destinationMaps, stayInCityAllowed)) {
		await automaticChooseDestination(player, response, {
			forcedLink, destinationMaps, cityStayScore
		});
		return;
	}

	sendDestinationCollector(context, player, response, {
		destinationMaps, mainPacket, stayInCityAllowed, cityStayScore
	});
}
