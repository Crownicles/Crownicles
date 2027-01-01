import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import {
	MapLink, MapLinkDataController
} from "../../data/MapLink";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { MapLocationDataController } from "../../data/MapLocation";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import {
	DisplayedDestination, ReactionCollectorCart
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCart";
import Player from "../database/game/models/Player";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventCartPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventCartPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import { crowniclesInstance } from "../../app";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { hasAffectionFlag } from "../alterations/AffectionFlags";
import { refuseSpendingWhileInDebt } from "../death/FrozenMoney";

type CartResult = {
	destination: MapLink;
	scamDestination?: MapLink;
	isScam: boolean;
	isDisplayed: boolean;
	hiddenByAffection?: boolean;
	price: number;
};

function getEndCallback(player: Player, destination: CartResult): EndCallback {
	return async (collector, response) => {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.CART_SMALL_EVENT);
		await withLockedPlayerAndMissionsSafe(player, "cart endCallback", lockedPlayer =>
			runCartEndCallbackUnderLock(lockedPlayer, destination, collector, response));
	};
}

/**
 * Refuse a paid ride to a player whose money is frozen by a debt at the notary
 */
function refusesPaidRide(player: Player, destination: CartResult, response: CrowniclesPacket[]): boolean {
	return destination.price > 0 && refuseSpendingWhileInDebt(player, response);
}

/**
 * Log the ride from the map link the player is leaving
 */
function logCartTeleportation(player: Player, newMapLink: MapLink): void {
	const originMapLink = MapLinkDataController.instance.getById(player.mapLinkId);
	if (originMapLink) {
		crowniclesInstance?.logsDatabase.logTeleportation(player.keycloakId, originMapLink, newMapLink).then();
	}
}

async function runCartEndCallbackUnderLock(
	player: Locked<Player>,
	destination: CartResult,
	collector: ReactionCollectorInstance,
	response: CrowniclesPacket[]
): Promise<void> {
	const reaction = collector.getFirstReaction();
	const packet: SmallEventCartPacket = {
		isScam: destination.isScam,
		isDisplayed: destination.isDisplayed,
		travelDone: {
			isAccepted: true,
			hasEnoughMoney: player.money >= destination.price
		},
		pointsWon: 0
	};

	if (reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name) {
		if (refusesPaidRide(player, destination, response)) {
			return;
		}
		if (packet.travelDone.hasEnoughMoney) {
			const gainScore = await PlayerSmallEvents.calculateCurrentScore(player);
			const scoreParameters = {
				amount: gainScore,
				response,
				reason: NumberChangeReason.SMALL_EVENT
			};
			await player.addScore(scoreParameters);
			await PlayerSmallEvents.removeSmallEventsOfPlayer(player.id);
			packet.pointsWon = scoreParameters.amount;
			const newMapLink = destination.isScam && destination.scamDestination ? destination.scamDestination : destination.destination;
			logCartTeleportation(player, newMapLink);
			await player.spendMoney({
				amount: destination.price, response, reason: NumberChangeReason.SMALL_EVENT
			});
			player.mapLinkId = newMapLink.id;
			packet.price = destination.price;
			if (!destination.hiddenByAffection) {
				packet.arrivalMapId = newMapLink.endMap;
			}
		}
		response.push(makePacket(SmallEventCartPacket, packet));
	}
	else {
		packet.travelDone.isAccepted = false;
		response.push(makePacket(SmallEventCartPacket, packet));
	}
	await player.save();
}

function generateRandomDestination(player: Player): CartResult {
	const chance = RandomUtils.crowniclesRandom.realZeroToOneInclusive();
	const destination = MapLinkDataController.instance.generateRandomMapLinkDifferentOfCurrent(player.mapLinkId);
	const result: CartResult = {
		destination,
		isScam: false,
		isDisplayed: true,
		price: 0
	};

	if (chance <= SmallEventConstants.CART.TRANSPARENT_TP_THRESHOLD) {
		// The player knows where they will be teleported
		result.price = SmallEventConstants.CART.TRANSPARENT_TP_PRICE;
	}
	else if (chance <= SmallEventConstants.CART.HIDDEN_TP_THRESHOLD) {
		// The player doesn't know where they will be teleported
		result.isDisplayed = false;
		result.price = SmallEventConstants.CART.HIDDEN_TP_PRICE;
	}
	else if (chance <= SmallEventConstants.CART.SCAM_THRESHOLD) {
		// The NPC lied about the destination but offers the trip for cheap
		result.isScam = true;
		result.scamDestination = MapLinkDataController.instance.generateRandomMapLinkDifferentOfCurrent(player.mapLinkId);
		result.price = SmallEventConstants.CART.SCAM_TP_PRICE;
	}
	else {
		// The trip is just cheap
		result.price = SmallEventConstants.CART.SCAM_TP_PRICE;
	}

	result.price = Math.round(result.price * (1 + RandomUtils.crowniclesRandom.realZeroToOneInclusive() * SmallEventConstants.CART.RANDOM_PRICE_BONUS));

	return result;
}

/**
 * Whether the affection of the player keeps them from knowing where the cart goes: they lost their way or their mind is confused
 */
function isDestinationHiddenByAffection(player: Player): boolean {
	return hasAffectionFlag(player, "disoriented") || hasAffectionFlag(player, "masksChoices");
}

/**
 * The cart of a player who cannot know its destination leaves for it like the mystery cart, at the price drawn for it
 */
function hideDestinationFromAffectedPlayer(player: Player, result: CartResult): CartResult {
	if (!isDestinationHiddenByAffection(player)) {
		return result;
	}
	return {
		destination: result.destination,
		isScam: false,
		isDisplayed: false,
		hiddenByAffection: true,
		price: result.price
	};
}

/**
 * What the player learns of the destination: nothing when their affection hides it
 */
function getDisplayedDestination(result: CartResult): DisplayedDestination {
	if (result.hiddenByAffection) {
		return {
			isDisplayed: false,
			hiddenByAffection: true
		};
	}
	return {
		isDisplayed: result.isDisplayed,
		id: result.destination.endMap,
		type: MapLocationDataController.instance.getById(result.destination.endMap)?.type
	};
}

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent: (player, {
		response, context
	}): void => {
		const randomDestination = hideDestinationFromAffectedPlayer(player, generateRandomDestination(player));

		const collector = new ReactionCollectorCart(
			getDisplayedDestination(randomDestination),
			randomDestination.price
		);

		const packet = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId]
			},
			getEndCallback(player, randomDestination)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.CART_SMALL_EVENT)
			.build();

		response.push(packet);
	}
};
