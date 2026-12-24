import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportUseTokensAcceptPacketRes,
	CommandReportUseTokensRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { Player } from "../database/game/models/Player";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import { TravelTime } from "../maps/TravelTime";
import { Maps } from "../maps/Maps";
import { Millisecond } from "../../../../Lib/src/types/TimeTypes";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { ReactionCollectorUseTokens } from "../../../../Lib/src/packets/interaction/ReactionCollectorUseTokens";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	calculateTokenCost,
	canUseTokensAtLocation
} from "./ReportTravelService";
import {
	USE_TOKENS_VALIDATION_REASONS, UseTokensValidationReason
} from "./ReportValidationConstants";
import { endAlterationUnderLock } from "../alterations/PlayerAlterations";
import {
	ACTIVITY_EXITS, ALTERATION_END_CAUSES, ALTERATION_SLOTS
} from "../../../../Lib/src/constants/AlterationConstants";

/**
 * Execute the token usage after confirmation
 *
 * Concurrency: the read-validate-spend-save sequence on
 * `player.tokens` runs inside `withLockedPlayerAndMissions` so two concurrent
 * use-tokens confirmations cannot both pass the affordability check on
 * the same stale snapshot and cause a lost-update on the player's
 * tokens.
 */
async function acceptUseTokens(
	player: Player,
	tokenCost: number,
	response: CrowniclesPacket[]
): Promise<void> {
	await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
		// If player no longer has enough tokens, abort.
		if (lockedPlayer.tokens < tokenCost) {
			return;
		}

		// Spend the tokens (use original cost for clarity to the user)
		await lockedPlayer.useTokens({
			amount: tokenCost,
			response,
			reason: NumberChangeReason.REPORT_TOKENS
		});

		/*
		 * The tokens also skip the activity they can end (occupied, working, fishing, sore feet). The affection does not
		 * live that pause, in which no event happens: only the way to the next small event advances it
		 */
		if (lockedPlayer.getActivity().allowsExit(ACTIVITY_EXITS.TOKENS)) {
			await endAlterationUnderLock(lockedPlayer, {
				slot: ALTERATION_SLOTS.ACTIVITY,
				cause: ALTERATION_END_CAUSES.TOKENS,
				reason: NumberChangeReason.REPORT_TOKENS,
				response,
				notify: true
			});
		}

		// Recalculate travel data AFTER removing the effect to get the correct next step time
		const updatedDate = new Date();
		const updatedTimeData = await TravelTime.getTravelData(lockedPlayer, updatedDate);

		/*
		 * The road leaving the PVE island is shorter than the time between two small events: the player only travels to
		 * its end, as the time travelled is rewarded on arrival
		 */
		const nextStepTime = Maps.isLeavingPveIsland(lockedPlayer) ? updatedTimeData.travelEndTime : updatedTimeData.nextSmallEventTime;
		const timeToNextStep = Math.max(nextStepTime - updatedDate.valueOf(), 0);

		// Make the player time travel to the next step of the trip
		await TravelTime.timeTravelMilliseconds(
			lockedPlayer,
			asMilliseconds(timeToNextStep),
			NumberChangeReason.REPORT_TOKENS
		);

		await lockedPlayer.save();

		// Check if player arrived at destination
		const newDate = new Date();
		const isArrived = Maps.isArrived(lockedPlayer, newDate);

		response.push(makePacket(CommandReportUseTokensAcceptPacketRes, {
			tokensSpent: tokenCost,
			isArrived
		}));
	});
}

/**
 * Create the use tokens collector
 */
export function createUseTokensCollector(
	player: Player,
	tokenCost: number,
	context: PacketContext,
	response: CrowniclesPacket[]
): void {
	const collector = new ReactionCollectorUseTokens(tokenCost, player.tokens);

	const endCallback: EndCallback = async (collector, response) => {
		const reaction = collector.getFirstReaction();

		if (reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name) {
			await acceptUseTokens(player, tokenCost, response);
		}
		else {
			response.push(makePacket(CommandReportUseTokensRefusePacketRes, {}));
		}

		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_USE_TOKENS);
	};

	const collectorPacket = new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1,
			mainPacket: false
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.REPORT_USE_TOKENS)
		.build();

	response.push(collectorPacket);
}

/**
 * Valid token cost result
 */
interface ValidTokenCostResult {
	valid: true;
	tokenCost: number;
}

/**
 * Invalid token cost result
 *
 * `reason` distinguishes a player who simply cannot use tokens here
 * (`NOT_ELIGIBLE`) from an eligible player who lacks the tokens to pay
 * (`INSUFFICIENT_TOKENS`). The latter is offered the token merchant; in
 * that case `tokenCost` carries the price (in tokens) to advance.
 */
interface InvalidTokenCostResult {
	valid: false;
	reason: UseTokensValidationReason;
	tokenCost?: number;
}

/**
 * Validate and get token cost for use tokens request
 */
export function validateUseTokensRequest(
	player: Player,
	effectId: string,
	effectRemainingTime: Millisecond
): ValidTokenCostResult | InvalidTokenCostResult {
	// Check if the player can use tokens at their current location
	if (!canUseTokensAtLocation(player)) {
		return {
			valid: false,
			reason: USE_TOKENS_VALIDATION_REASONS.NOT_ELIGIBLE
		};
	}

	const tokenCostResult = calculateTokenCost(effectId, effectRemainingTime);

	if (!tokenCostResult.canUseTokens) {
		return {
			valid: false,
			reason: USE_TOKENS_VALIDATION_REASONS.NOT_ELIGIBLE
		};
	}

	if (player.tokens < tokenCostResult.cost) {
		return {
			valid: false,
			reason: USE_TOKENS_VALIDATION_REASONS.INSUFFICIENT_TOKENS,
			tokenCost: tokenCostResult.cost
		};
	}

	return {
		valid: true,
		tokenCost: tokenCostResult.cost
	};
}
