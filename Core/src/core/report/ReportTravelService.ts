import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportTravelSummaryRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { Player } from "../database/game/models/Player";
import { TravelTime } from "../maps/TravelTime";
import { Maps } from "../maps/Maps";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { Effect } from "../../../../Lib/src/types/Effect";
import { TokensConstants } from "../../../../Lib/src/constants/TokensConstants";
import {
	Millisecond, millisecondsToMinutes
} from "../../../../Lib/src/utils/TimeUtils";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { CityDataController } from "../../data/City";
import { hidesTokenOffer } from "../onboarding/OnboardingTokens";
import { ACTIVITY_EXITS } from "../../../../Lib/src/constants/AlterationConstants";
import { buildAffectionSheet } from "../alterations/AffectionSheet";
import { buildActivityExitsData } from "./ReportActivityExitService";
import { buildSailData } from "./ReportSailService";
import { buildHealthAlertData } from "../death/HealthAlert";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { currentOnboardingMission } from "../onboarding/OnboardingSmallEvents";

/**
 * Token cost calculation result
 */
export interface TokenCostResult {
	cost: number;
	canUseTokens: true;
}

/**
 * Result indicating tokens cannot be used
 */
export interface TokenCostUnavailable {
	canUseTokens: false;
}

/**
 * Calculate the token cost for advancing using tokens. The tokens also skip the activities they can end (occupied,
 * working, fishing, sore feet), at a cost growing with the remaining time; no other activity can be skipped
 * @param effectId - The current activity of the player
 * @param effectRemainingTime - The remaining time of the activity in milliseconds
 */
export function calculateTokenCost(effectId: string, effectRemainingTime: Millisecond): TokenCostResult | TokenCostUnavailable {
	// If the activity has expired (remaining time <= 0), treat it as no activity
	const activity = effectRemainingTime > 0 ? Effect.getById(effectId) ?? Effect.NO_EFFECT : Effect.NO_EFFECT;
	const skipsActivity = activity !== Effect.NO_EFFECT;
	if (skipsActivity && !activity.allowsExit(ACTIVITY_EXITS.TOKENS)) {
		return { canUseTokens: false };
	}

	// Base cost is 1 token, plus 1 token per 20 minutes of the remaining activity
	let cost = TokensConstants.REPORT.BASE_COST;
	if (skipsActivity) {
		const remainingMinutes = millisecondsToMinutes(effectRemainingTime);
		cost += Math.ceil(remainingMinutes / TokensConstants.REPORT.MINUTES_PER_ADDITIONAL_TOKEN);
	}

	// Cap the cost at the maximum
	return {
		canUseTokens: true,
		cost: Math.min(cost, TokensConstants.REPORT.MAX_COST)
	};
}

/**
 * Travel summary data structure
 */
interface TravelSummaryData {
	effect: string | null;
	startTime: number;
	arriveTime: number;
	effectEndTime: number | null;
	effectDuration: number;
	lastStopTime: number;
	nextSmallEventTime: number;
	lastSmallEventId: string | null;
	isOnBoat: boolean;
}

/**
 * Build travel summary data from player state
 */
async function buildTravelSummaryData(player: Player, date: Date, effectId: string | null): Promise<TravelSummaryData> {
	const timeData = await TravelTime.getTravelData(player, date);
	const lastMiniEvent = await PlayerSmallEvents.getLastOfPlayer(player.id);

	return {
		effect: effectId,
		startTime: timeData.travelStartTime,
		arriveTime: timeData.travelEndTime,
		effectEndTime: effectId ? timeData.effectEndTime : null,
		effectDuration: timeData.effectDuration,
		lastStopTime: timeData.lastStopTime,
		nextSmallEventTime: timeData.nextSmallEventTime,
		lastSmallEventId: lastMiniEvent ? lastMiniEvent.eventType : null,
		isOnBoat: Maps.isOnBoat(player)
	};
}

/**
 * Energy display data
 */
interface EnergyDisplayData {
	show: boolean;
	current: number;
	max: number;
}

/**
 * Build energy display data
 */
function buildEnergyData(player: Player, showEnergy: boolean, playerActiveObjects: PlayerActiveObjects): EnergyDisplayData {
	return {
		show: showEnergy,
		current: showEnergy ? player.getCumulativeEnergy(playerActiveObjects) : 0,
		max: showEnergy ? player.getMaxCumulativeEnergy(playerActiveObjects) : 0
	};
}

/**
 * Points display data
 */
interface PointsDisplayData {
	show: boolean;
	cumulated: number;
}

/**
 * Build points display data
 */
async function buildPointsData(player: Player, showEnergy: boolean): Promise<PointsDisplayData> {
	return {
		show: !showEnergy,
		cumulated: !showEnergy ? await PlayerSmallEvents.calculateCurrentScore(player) : 0
	};
}

/**
 * Token button data
 */
interface TokenButtonData {
	cost: number;
	canAfford: boolean;
}

/**
 * Check if the player can use tokens at their current location
 * Tokens can only be used on the main continent and on the road leaving the PVE island (not on the boat, not on the PVE island)
 * @param player - The player to check
 */
export function canUseTokensAtLocation(player: Player): boolean {
	if (Maps.isLeavingPveIsland(player)) {
		return true;
	}

	// Otherwise, tokens can only be used on the main continent
	if (!Maps.isOnContinent(player)) {
		return false;
	}

	// Tokens cannot be used on the boat or on the PVE island
	return !(Maps.isOnBoat(player) || Maps.isOnPveIsland(player));
}

/**
 * Build token button data if applicable
 */
function buildTokenData(
	tokenCostResult: TokenCostResult | TokenCostUnavailable,
	player: Player
): TokenButtonData | undefined {
	if (!tokenCostResult.canUseTokens) {
		return undefined;
	}

	// Check if the player can use tokens at their current location
	if (!canUseTokensAtLocation(player)) {
		return undefined;
	}

	const canAfford = player.tokens >= tokenCostResult.cost;
	if (hidesTokenOffer(player, canAfford)) {
		return undefined;
	}

	return {
		cost: tokenCostResult.cost,
		canAfford
	};
}

/**
 * The sheet of the affection of the player, told at the head of the report, when they have one
 */
async function affectionSheetField(player: Player, date: Date): Promise<Pick<CommandReportTravelSummaryRes, "affectionSheet">> {
	const affectionSheet = await buildAffectionSheet(player, date);
	return affectionSheet ? { affectionSheet } : {};
}

function isStationaryInCity(player: Player): boolean {
	if (!player.insideCity) {
		return false;
	}
	const destinationId = player.getDestinationId();
	return destinationId !== null && Boolean(CityDataController.instance.getCityByMapId(destinationId));
}

/**
 * Build the location where the player is currently staying on the road
 */
export async function buildTravelSummary(
	player: Player,
	date: Date,
	effectId: string | null
): Promise<CommandReportTravelSummaryRes> {
	const timeData = await TravelTime.getTravelData(player, date);
	const showEnergy = Maps.isOnPveIsland(player) || Maps.isOnBoat(player);
	const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);

	const travelSummaryData = await buildTravelSummaryData(player, date, effectId);
	const endMap = player.getDestination();
	const startMap = player.getPreviousMap();

	// Calculate token cost
	const tokenCostResult = calculateTokenCost(effectId ?? Effect.NO_EFFECT.id, timeData.effectRemainingTime);
	const onboardingMission = currentOnboardingMission(await PlayerMissionsInfos.getOfPlayer(player.id));

	return makePacket(CommandReportTravelSummaryRes, {
		effect: travelSummaryData.effect ?? undefined,
		startTime: travelSummaryData.startTime,
		arriveTime: travelSummaryData.arriveTime,
		effectEndTime: travelSummaryData.effectEndTime ?? undefined,
		effectDuration: travelSummaryData.effectDuration,
		points: await buildPointsData(player, showEnergy),
		energy: buildEnergyData(player, showEnergy, playerActiveObjects),
		endMap: {
			id: endMap?.id ?? 0,
			type: endMap?.type ?? ""
		},
		lastStopTime: travelSummaryData.lastStopTime,
		nextStopTime: travelSummaryData.nextSmallEventTime,
		lastSmallEventId: travelSummaryData.lastSmallEventId ?? undefined,
		startMap: {
			id: startMap?.id ?? 0,
			type: startMap?.type ?? ""
		},
		isOnBoat: travelSummaryData.isOnBoat,
		tokens: buildTokenData(tokenCostResult, player),
		...await affectionSheetField(player, date),
		...buildActivityExitsData(player, date),
		...await buildSailData(player, date),
		isInCity: isStationaryInCity(player),
		...await buildDeathThreatData(player, date),
		...onboardingMission ? { onboardingMission } : {}
	});
}

export async function sendTravelPath(
	player: Player,
	response: CrowniclesPacket[],
	date: Date,
	effectId: string | null
): Promise<void> {
	response.push(await buildTravelSummary(player, date, effectId));
}

/**
 * What the report shows about the threat of death: the health alert and the debt left by a former death
 */
async function buildDeathThreatData(player: Player, date: Date): Promise<Pick<CommandReportTravelSummaryRes, "healthAlert" | "debt" | "debtShortfall">> {
	const healthAlert = await buildHealthAlertData(player, date);
	return {
		...healthAlert ? { healthAlert } : {},
		...player.isMoneyFrozen()
			? {
				debt: player.debt,
				debtShortfall: Math.max(0, player.debt - player.money)
			}
			: {}
	};
}
