import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportEquipmentChangedRes,
	CommandReportPacketReq,
	CommandReportSetOffPacketReq,
	CommandReportStayInCity,
	CommandReportReinforceSailPacketReq,
	CommandReportUseTokensPacketReq,
	CommandReportWakeUpPacketReq
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { Player } from "../../core/database/game/models/Player";
import { Maps } from "../../core/maps/Maps";
import { MapLinkDataController } from "../../data/MapLink";
import { Constants } from "../../../../Lib/src/constants/Constants";
import {
	getDateLogs, getTimeFromXHoursAgo
} from "../../../../Lib/src/utils/TimeUtils";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { CITY_SERVICES } from "../../../../Lib/src/constants/CityServiceConstants";
import { MissionsController } from "../../core/missions/MissionsController";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { TravelTime } from "../../core/maps/TravelTime";
import { MapLocationDataController } from "../../data/MapLocation";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { Effect } from "../../../../Lib/src/types/Effect";
import { PacketUtils } from "../../core/utils/PacketUtils";
import { ReactionCollectorRefuseReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	City, CityDataController
} from "../../data/City";
import {
	ReactionCollectorCity,
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityData,
	ReactionCollectorDoctorReaction,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorCityShopReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorEnchantReaction,
	ReactionCollectorEnchanterDisenchantReaction,
	ReactionCollectorExitCityReaction,
	ReactionCollectorHomeBedReaction,
	ReactionCollectorHomeChestCloseReaction,
	ReactionCollectorHomeMenuReaction,
	ReactionCollectorInnMealReaction,
	ReactionCollectorInnRoomReaction,
	ReactionCollectorUpgradeItemReaction,
	ReactionCollectorBlacksmithMenuReaction,
	ReactionCollectorBlacksmithUpgradeReaction,
	ReactionCollectorBlacksmithEnchantmentTransferReaction,
	ReactionCollectorScrapDealerMenuReaction,
	ReactionCollectorScrapDealerRecycleReaction,
	ReactionCollectorRoyalBlacksmithMenuReaction,
	ReactionCollectorRoyalBlacksmithUpgradeReaction,
	ReactionCollectorRoyalBlacksmithVeilSettingReaction,
	ReactionCollectorGardenHarvestReaction,
	ReactionCollectorGardenWaterReaction,
	ReactionCollectorGardenCompostReaction,
	ReactionCollectorGuildDomainMenuReaction,
	ReactionCollectorGuildDomainNotaryReaction,
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorApartmentClaimRentReaction,
	ReactionCollectorNotaryRepayDebtReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	Guild, Guilds
} from "../../core/database/game/models/Guild";
import {
	GuildBuilding, GuildDomainConstants
} from "../../../../Lib/src/constants/GuildDomainConstants";
import { BuildingUpgradeEligibilityMap } from "../../../../Lib/src/types/GuildDomainEligibility";
import { GuildPets } from "../../core/database/game/models/GuildPet";
import { PetEntities } from "../../core/database/game/models/PetEntity";
import {
	InventorySlot, InventorySlots
} from "../../core/database/game/models/InventorySlot";
import { Homes } from "../../core/database/game/models/Home";
import { Materials } from "../../core/database/game/models/Material";
import {
	createUseTokensCollector,
	validateUseTokensRequest
} from "../../core/report/ReportTokenService";
import { openTokenMerchant } from "../../core/report/ReportTokenMerchantService";
import {
	handleSetOff, handleWakeUp
} from "../../core/report/ReportActivityExitService";
import {
	buildCityRestData, getAvailableCityServices
} from "../../core/report/ReportCityServiceAvailability";
import { offerToReinforceSail } from "../../core/report/ReportSailService";
import { USE_TOKENS_VALIDATION_REASONS } from "../../core/report/ReportValidationConstants";
import {
	cureAffectionUnderLock, endFinishedAlterationsUnderLock, runUnderAlterationsLock
} from "../../core/alterations/PlayerAlterations";
import {
	buildCityAlterationData, findCityClosingAlteration, refuseCityReaction
} from "../../core/alterations/CityAlterations";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { splitInventorySlots } from "../../core/utils/ItemSlotUtils";
import {
	getDoctorPrice, handleDoctorReaction
} from "../../core/report/ReportCityDoctorService";
import {
	executeSmallEvent, getSmallEventToForce
} from "../../core/report/ReportSmallEventService";
import { chooseDestination } from "../../core/report/ReportDestinationService";
import {
	getRewardedCityStayMinutes, leaveCityUnderLock
} from "../../core/report/ReportCityStayScoreService";
import { withLockedPlayerAndMissionsSafe } from "../../core/utils/withLockedPlayerAndMissionsSafe";
import { doRandomBigEvent } from "../../core/report/ReportBigEventService";
import { doPVEBoss } from "../../core/report/ReportPveService";
import { sendTravelPath } from "../../core/report/ReportTravelService";
import { crowniclesInstance } from "../../app";
import {
	CityMenuMask, CityVisitExitReason, CityVisitExitReasonValue
} from "../../core/database/logs/LogsCityLogger";
import { runWithDeferredCollectorStop } from "../../core/report/ReportCityShopHandoff";
import {
	HomeNestedMenuId, HomeNestedMenuIds
} from "../../../../Lib/src/constants/HomeNestedMenuIds";
import {
	CityNestedMenuId, CityNestedMenuIds
} from "../../../../Lib/src/constants/CityNestedMenuIds";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

const CITY_REACTION_MENU_MASK = new Map<string, number>([
	[ReactionCollectorDoctorReaction.name, CityMenuMask.DOCTOR],
	[ReactionCollectorInnMealReaction.name, CityMenuMask.INN],
	[ReactionCollectorInnRoomReaction.name, CityMenuMask.INN],
	[ReactionCollectorBlacksmithMenuReaction.name, CityMenuMask.BLACKSMITH],
	[ReactionCollectorBlacksmithUpgradeReaction.name, CityMenuMask.BLACKSMITH],
	[ReactionCollectorBlacksmithEnchantmentTransferReaction.name, CityMenuMask.BLACKSMITH],
	[ReactionCollectorScrapDealerMenuReaction.name, CityMenuMask.SCRAP_DEALER],
	[ReactionCollectorScrapDealerRecycleReaction.name, CityMenuMask.SCRAP_DEALER],
	[ReactionCollectorRoyalBlacksmithMenuReaction.name, CityMenuMask.ROYAL_BLACKSMITH],
	[ReactionCollectorRoyalBlacksmithUpgradeReaction.name, CityMenuMask.ROYAL_BLACKSMITH],
	[ReactionCollectorRoyalBlacksmithVeilSettingReaction.name, CityMenuMask.ROYAL_BLACKSMITH],
	[ReactionCollectorUpgradeItemReaction.name, CityMenuMask.HOME],
	[ReactionCollectorEnchantReaction.name, CityMenuMask.ENCHANTER],
	[ReactionCollectorEnchanterDisenchantReaction.name, CityMenuMask.ENCHANTER],
	[ReactionCollectorCityShopReaction.name, CityMenuMask.SHOP],
	[ReactionCollectorApartmentBuyReaction.name, CityMenuMask.NOTARY],
	[ReactionCollectorApartmentClaimRentReaction.name, CityMenuMask.NOTARY],
	[ReactionCollectorNotaryRepayDebtReaction.name, CityMenuMask.NOTARY],
	[ReactionCollectorCityBuyHomeReaction.name, CityMenuMask.HOME],
	[ReactionCollectorCityUpgradeHomeReaction.name, CityMenuMask.HOME],
	[ReactionCollectorCityMoveHomeReaction.name, CityMenuMask.HOME],
	[ReactionCollectorHomeMenuReaction.name, CityMenuMask.HOME],
	[ReactionCollectorHomeBedReaction.name, CityMenuMask.HOME],
	[ReactionCollectorHomeChestCloseReaction.name, CityMenuMask.HOME],
	[ReactionCollectorGuildDomainMenuReaction.name, CityMenuMask.GUILD_DOMAIN],
	[ReactionCollectorGuildDomainNotaryReaction.name, CityMenuMask.GUILD_DOMAIN],
	[ReactionCollectorGardenHarvestReaction.name, CityMenuMask.GARDEN_OR_COOKING],
	[ReactionCollectorGardenWaterReaction.name, CityMenuMask.GARDEN_OR_COOKING],
	[ReactionCollectorGardenCompostReaction.name, CityMenuMask.GARDEN_OR_COOKING]
]);
import {
	buildBlacksmithData
} from "../../core/report/ReportBlacksmithService";
import { buildRoyalBlacksmithData } from "../../core/report/ReportRoyalBlacksmithService";
import { handleRoyalBlacksmithUpgradeReaction } from "../../core/report/ReportCityRoyalBlacksmithService";
import { handleVeilSettingReaction } from "../../core/report/ReportCityVeilSettingService";
import {
	buildAvailableEnchanterData,
	buildHomeData,
	buildScrapDealerData,
	buildApartmentNotaryData,
	handleBlacksmithEnchantmentTransferReaction,
	handleBlacksmithUpgradeReaction,
	handleScrapDealerRecycleReaction,
	handleBuyHomeReaction,
	handleCityShopReaction,
	handleEnchantReaction,
	handleEnchanterDisenchantReaction,
	handleHomeBedReaction,
	handleInnMealReaction,
	handleInnRoomReaction,
	handleMoveHomeReaction,
	handleUpgradeHomeReaction,
	handleUpgradeItemReaction,
	isCityShopEmpty
} from "../../core/report/ReportCityService";
import { handleGuildDomainNotaryReaction } from "../../core/report/ReportCityGuildDomainService";
import { handleGardenCompostReaction } from "../../core/report/ReportGardenService";
import {
	buildNotaryDebtData,
	handleApartmentBuyReaction,
	handleApartmentClaimRentReaction,
	handleNotaryRepayDebtReaction
} from "../../core/report/ReportCityNotaryService";
import { deliverRoyalLetter } from "../../core/onboarding/RoyalMail";
import { hidesTokenOffer } from "../../core/onboarding/OnboardingTokens";
import { refuseSpendingWhileInDebt } from "../../core/death/FrozenMoney";

/**
 * Handle the case where the player is stationary inside a city.
 * Shows the city menu unless an alteration keeps it closed (an activity: an affection leaves it open), otherwise the
 * screen of the activity with its exits.
 * @returns true if the request was handled and the caller must return early
 */
async function tryHandleStationaryInCity(params: {
	context: PacketContext;
	response: CrowniclesPacket[];
	player: Player;
	currentDate: Date;
	city: City | undefined;
	forceSpecificEvent: number;
}): Promise<boolean> {
	const {
		context, response, player, currentDate, city, forceSpecificEvent
	} = params;
	if (!city || !player.insideCity) {
		return false;
	}
	if (!findCityClosingAlteration(player, currentDate)) {
		await sendCityCollector(context, response, player, city, { forceSpecificEvent });
	}
	else {
		await sendTravelPath(player, response, currentDate, player.effectId);
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND);
	}
	return true;
}

/**
 * Arriving in a city cures the affections it cures (lost, scared)
 */
async function cureOnCityArrival(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await runUnderAlterationsLock(player, async lockedPlayer => {
		await cureAffectionUnderLock(lockedPlayer, ALTERATION_REMEDIES.CITY_ARRIVAL, {
			response,
			notify: true
		});
	});
}

/**
 * Handle the "player just arrived at their destination" case: PVE boss on the island,
 * otherwise a random big event. Unblocks the player afterwards.
 */
async function handleArrival(
	context: PacketContext,
	response: CrowniclesPacket[],
	player: Player,
	forceSpecificEvent: number
): Promise<void> {
	try {
		if (Maps.isOnPveIsland(player)) {
			await doPVEBoss(player, response, context);
		}
		else {
			await doRandomBigEvent(context, response, player, forceSpecificEvent);
		}
	}
	finally {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND);
	}
}

/**
 * Handle the travelling player: trigger a small event when due, otherwise advance the
 * travel state (send path, start a travel, or choose a destination). Unblocks afterwards.
 */
async function continueTravelOrEvent(
	context: PacketContext,
	response: CrowniclesPacket[],
	player: Player,
	currentDate: Date,
	forceSmallEvent: string | null
): Promise<void> {
	const currentEffectFinished = player.currentEffectFinished(currentDate);
	const smallEvent = getSmallEventToForce(player, forceSmallEvent, currentEffectFinished);
	if (smallEvent || await needSmallEvent(player, currentDate)) {
		await executeSmallEvent(response, player, context, smallEvent);
	}
	else if (!currentEffectFinished) {
		await sendTravelPath(player, response, currentDate, player.effectId);
	}
	else if (!player.mapLinkId) {
		await Maps.startTravel(player, MapLinkDataController.instance.getRandomLinkOnMainContinent(), Date.now());
	}
	else if (!Maps.isTravelling(player)) {
		await chooseDestination(context, player, null, response);
	}
	else {
		await sendTravelPath(player, response, currentDate, null);
	}
	BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND);
}

export default class ReportCommand {
	@commandRequires(CommandReportPacketReq, {
		action: BLOCKABLE_ACTIONS.REPORT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async execute(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandReportPacketReq,
		context: PacketContext,
		forceSmallEvent: string | null = null,
		forceSpecificEvent = -1
	): Promise<void> {
		if (player.score === 0 && player.effectId === Effect.NOT_STARTED.id) {
			await initiateNewPlayerOnTheAdventure(player);
		}

		BlockingUtils.blockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND, Constants.MESSAGES.COLLECTOR_TIME * 3); // MaxTime here is to prevent any accident permanent blocking

		await MissionsController.update(player, response, { missionId: "commandReport" });
		await deliverRoyalLetter(player, response);

		const currentDate = new Date();

		// The alterations whose time is over end here, told at the start of the report
		await runUnderAlterationsLock(player, lockedPlayer => endFinishedAlterationsUnderLock(lockedPlayer, {
			response,
			notify: true,
			date: currentDate
		}));
		const destinationId = player.getDestinationId();
		const city = destinationId === null ? undefined : CityDataController.instance.getCityByMapId(destinationId);
		if (await tryHandleStationaryInCity({
			context, response, player, currentDate, city, forceSpecificEvent
		})) {
			return;
		}

		if (Maps.isArrived(player, currentDate)) {
			if (city) {
				await cureOnCityArrival(player, response);
			}
			await handleArrival(context, response, player, forceSpecificEvent);
			return;
		}

		await continueTravelOrEvent(context, response, player, currentDate, forceSmallEvent);
	}

	@commandRequires(CommandReportUseTokensPacketReq, {
		action: BLOCKABLE_ACTIONS.REPORT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async useTokens(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandReportUseTokensPacketReq,
		context: PacketContext
	): Promise<void> {
		const currentDate = new Date();
		const timeData = await TravelTime.getTravelData(player, currentDate);

		const validation = validateUseTokensRequest(player, player.effectId, timeData.effectRemainingTime);

		if (!validation.valid) {
			const insufficient = validation.reason === USE_TOKENS_VALIDATION_REASONS.INSUFFICIENT_TOKENS;
			if (insufficient && !hidesTokenOffer(player, false)) {
				await openTokenMerchant(player, context, response);
			}
			return;
		}

		createUseTokensCollector(player, validation.tokenCost, context, response);
	}

	/**
	 * Reinforce the sail of the boat leaving the PVE island to arrive sooner
	 */
	@commandRequires(CommandReportReinforceSailPacketReq, {
		action: BLOCKABLE_ACTIONS.REPORT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async reinforceSail(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandReportReinforceSailPacketReq,
		context: PacketContext
	): Promise<void> {
		await offerToReinforceSail(player, context, response);
	}

	/**
	 * Wake up before the end of the sleep, from the report or from the refusal of a command
	 */
	@commandRequires(CommandReportWakeUpPacketReq, {
		action: BLOCKABLE_ACTIONS.REPORT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async wakeUp(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandReportWakeUpPacketReq
	): Promise<void> {
		await handleWakeUp(player, response);
	}

	/**
	 * Set off again on sore feet, from the report or from the refusal of a command
	 */
	@commandRequires(CommandReportSetOffPacketReq, {
		action: BLOCKABLE_ACTIONS.REPORT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async setOff(
		response: CrowniclesPacket[],
		player: Player,
		_packet: CommandReportSetOffPacketReq
	): Promise<void> {
		await handleSetOff(player, response);
	}
}

function cityCollectorEndCallback(context: PacketContext, player: Player, forceSpecificEvent: number, city: City): EndCallback {
	const enterDate = getDateLogs();
	return async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND);
		const firstReaction = collector.getFirstReaction();
		let exitReason: CityVisitExitReasonValue;
		let menusOpenedMask = 0;
		if (!firstReaction) {
			exitReason = CityVisitExitReason.TIMEOUT;
		}
		else if (firstReaction.reaction.type === ReactionCollectorRefuseReaction.name) {
			exitReason = CityVisitExitReason.REFUSE;
		}
		else if (firstReaction.reaction.type === ReactionCollectorExitCityReaction.name) {
			exitReason = CityVisitExitReason.EXIT_BUTTON;
		}
		else {
			exitReason = CityVisitExitReason.ENGAGED;
			menusOpenedMask = CITY_REACTION_MENU_MASK.get(firstReaction.reaction.type) ?? 0;
		}
		crowniclesInstance?.logsDatabase.logCityVisit({
			keycloakId: player.keycloakId,
			cityId: city.id,
			enterDate,
			exitDate: getDateLogs(),
			exitReason,
			menusOpenedMask
		}).then();
		if (!firstReaction || firstReaction.reaction.type === ReactionCollectorRefuseReaction.name) {
			response.push(makePacket(CommandReportStayInCity, {}));
		}
		else {
			await player.reload();
			await handleCityReaction(firstReaction.reaction.type, {
				context,
				player,
				forceSpecificEvent,
				city,
				response,
				reactionData: firstReaction.reaction.data,
				collectorData: collector.creationPacket.data.data,
				collectorId: collector.creationPacket.id
			});
		}
	};
}

type CityReactionParams = {
	context: PacketContext;
	player: Player;
	forceSpecificEvent: number;
	city: City;
	response: CrowniclesPacket[];
	reactionData: unknown;
	collectorData: unknown;
	collectorId: string;
};

async function handleCityShopReactionWithDeferredStop(params: CityReactionParams): Promise<void> {
	await runWithDeferredCollectorStop(params.response, params.collectorId, async () => {
		await handleCityShopReaction({
			player: params.player,
			city: params.city,
			shopId: (params.reactionData as ReactionCollectorCityShopReaction).shopId,
			context: params.context,
			response: params.response,
			onClose: async (closeResponse): Promise<void> => {
				await params.player.reload();
				await sendCityCollector(
					params.context,
					closeResponse,
					params.player,
					params.city,
					{ forceSpecificEvent: params.forceSpecificEvent }
				);
			}
		});
	});
}

const NOOP_REACTION = (): Promise<void> => Promise.resolve();

/**
 * Send the city again, rebuilt from the current inventory, on the given menu
 */
async function reopenCity(params: CityReactionParams, initialMenu: HomeNestedMenuId | CityNestedMenuId): Promise<void> {
	await runWithDeferredCollectorStop(params.response, params.collectorId, () => sendCityCollector(
		params.context,
		params.response,
		params.player,
		params.city,
		{
			forceSpecificEvent: params.forceSpecificEvent,
			initialMenu
		}
	));
}

/**
 * Act on an equipment listed by a city menu, and reopen that menu up to date when the equipment changed in the meantime
 */
async function runListedEquipmentAction(
	params: CityReactionParams,
	initialMenu: HomeNestedMenuId | CityNestedMenuId,
	action: () => Promise<void>
): Promise<void> {
	await action();
	if (params.response.some(packet => packet instanceof CommandReportEquipmentChangedRes)) {
		await reopenCity(params, initialMenu);
	}
}

const CITY_REACTION_HANDLERS = new Map<string, (params: CityReactionParams) => Promise<void>>([
	[
		ReactionCollectorDoctorReaction.name, async (params): Promise<void> => {
			await handleDoctorReaction(params.player, params.city, params.collectorData as ReactionCollectorCityData, params.response);
		}
	],
	[
		ReactionCollectorExitCityReaction.name, async (params): Promise<void> => {
			let cityStayScore = 0;
			await withLockedPlayerAndMissionsSafe(params.player, "report.exitCity", async lockedPlayer => {
				cityStayScore = await leaveCityUnderLock(lockedPlayer, params.response, new Date());
			});
			await params.player.reload();
			await chooseDestination(params.context, params.player, null, params.response, {
				mainPacket: true,
				allowStayInCity: false,
				cityStayScore
			});
		}
	],
	[
		ReactionCollectorInnMealReaction.name, async (params): Promise<void> => {
			await handleInnMealReaction(params.player, params.reactionData as ReactionCollectorInnMealReaction, params.response);
		}
	],
	[
		ReactionCollectorInnRoomReaction.name, async (params): Promise<void> => {
			await handleInnRoomReaction(params.player, params.reactionData as ReactionCollectorInnRoomReaction, params.response);
		}
	],
	[
		ReactionCollectorEnchantReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, CityNestedMenuIds.ENCHANTER, () => handleEnchantReaction(
				params.player,
				params.reactionData as ReactionCollectorEnchantReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[
		ReactionCollectorEnchanterDisenchantReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, CityNestedMenuIds.ENCHANTER, () => handleEnchanterDisenchantReaction(
				params.player,
				params.reactionData as ReactionCollectorEnchanterDisenchantReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[
		ReactionCollectorCityBuyHomeReaction.name, async (params): Promise<void> => {
			await handleBuyHomeReaction(params.player, params.city, params.collectorData as ReactionCollectorCityData, params.response);
		}
	],
	[
		ReactionCollectorCityUpgradeHomeReaction.name, async (params): Promise<void> => {
			await handleUpgradeHomeReaction(params.player, params.city, params.collectorData as ReactionCollectorCityData, params.response);
		}
	],
	[
		ReactionCollectorCityMoveHomeReaction.name, async (params): Promise<void> => {
			await handleMoveHomeReaction(params.player, params.city, params.collectorData as ReactionCollectorCityData, params.response);
		}
	],
	[
		ReactionCollectorCityShopReaction.name, async (params): Promise<void> => {
			await handleCityShopReactionWithDeferredStop(params);
		}
	],
	[ReactionCollectorHomeMenuReaction.name, NOOP_REACTION],
	[
		ReactionCollectorHomeChestCloseReaction.name, async (params): Promise<void> => {
			await reopenCity(params, HomeNestedMenuIds.HOME);
		}
	],
	[
		ReactionCollectorHomeBedReaction.name, async (params): Promise<void> => {
			await handleHomeBedReaction(params.player, params.collectorData as ReactionCollectorCityData, params.response);
		}
	],
	[
		ReactionCollectorUpgradeItemReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, HomeNestedMenuIds.UPGRADE_STATION, () => handleUpgradeItemReaction(
				params.player,
				params.reactionData as ReactionCollectorUpgradeItemReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[ReactionCollectorBlacksmithMenuReaction.name, NOOP_REACTION],
	[
		ReactionCollectorBlacksmithUpgradeReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, CityNestedMenuIds.BLACKSMITH, () => handleBlacksmithUpgradeReaction(
				params.player,
				params.reactionData as ReactionCollectorBlacksmithUpgradeReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[
		ReactionCollectorBlacksmithEnchantmentTransferReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, CityNestedMenuIds.BLACKSMITH, () => handleBlacksmithEnchantmentTransferReaction(
				params.player,
				params.reactionData as ReactionCollectorBlacksmithEnchantmentTransferReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[ReactionCollectorScrapDealerMenuReaction.name, NOOP_REACTION],
	[
		ReactionCollectorScrapDealerRecycleReaction.name, async (params): Promise<void> => {
			await handleScrapDealerRecycleReaction(
				params.player,
				params.reactionData as ReactionCollectorScrapDealerRecycleReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			);
		}
	],
	[ReactionCollectorRoyalBlacksmithMenuReaction.name, NOOP_REACTION],
	[
		ReactionCollectorRoyalBlacksmithUpgradeReaction.name, async (params): Promise<void> => {
			await runListedEquipmentAction(params, CityNestedMenuIds.ROYAL_BLACKSMITH, () => handleRoyalBlacksmithUpgradeReaction(
				params.player,
				params.reactionData as ReactionCollectorRoyalBlacksmithUpgradeReaction,
				params.collectorData as ReactionCollectorCityData,
				params.response
			));
		}
	],
	[
		ReactionCollectorRoyalBlacksmithVeilSettingReaction.name, async (params): Promise<void> => {
			await handleVeilSettingReaction(params.player, params.response);
		}
	],
	[ReactionCollectorGardenHarvestReaction.name, NOOP_REACTION],
	[ReactionCollectorGardenWaterReaction.name, NOOP_REACTION],
	[
		ReactionCollectorGardenCompostReaction.name, async (params): Promise<void> => {
			const reaction = params.reactionData as ReactionCollectorGardenCompostReaction;
			await handleGardenCompostReaction(params.player, reaction.plantId, reaction.quantity, params.response);
		}
	],
	[ReactionCollectorGuildDomainMenuReaction.name, NOOP_REACTION],
	[
		ReactionCollectorGuildDomainNotaryReaction.name, async (params): Promise<void> => {
			await handleGuildDomainNotaryReaction(params.player, params.city, params.response);
		}
	],
	[
		ReactionCollectorApartmentBuyReaction.name, async (params): Promise<void> => {
			await handleApartmentBuyReaction(params.player, params.city, params.response);
		}
	],
	[
		ReactionCollectorApartmentClaimRentReaction.name, async (params): Promise<void> => {
			await handleApartmentClaimRentReaction(
				params.player,
				(params.reactionData as ReactionCollectorApartmentClaimRentReaction).apartmentId,
				params.response
			);
		}
	],
	[
		ReactionCollectorNotaryRepayDebtReaction.name, async (params): Promise<void> => {
			const { notaryDebt } = params.collectorData as ReactionCollectorCityData;
			if (!notaryDebt) {
				PacketUtils.pushInternalError(params.response, "Missing notary repayment offer");
				return;
			}
			await handleNotaryRepayDebtReaction(params.player, notaryDebt, params.response);
		}
	]
]);

/**
 * City reactions that spend the money of the player: refused while it is frozen by a debt at the notary
 */
const MONEY_SPENDING_CITY_REACTIONS: ReadonlySet<string> = new Set([
	ReactionCollectorDoctorReaction.name,
	ReactionCollectorInnMealReaction.name,
	ReactionCollectorInnRoomReaction.name,
	ReactionCollectorEnchantReaction.name,
	ReactionCollectorBlacksmithUpgradeReaction.name,
	ReactionCollectorBlacksmithEnchantmentTransferReaction.name,
	ReactionCollectorRoyalBlacksmithUpgradeReaction.name,
	ReactionCollectorRoyalBlacksmithVeilSettingReaction.name,
	ReactionCollectorCityBuyHomeReaction.name,
	ReactionCollectorCityUpgradeHomeReaction.name,
	ReactionCollectorCityMoveHomeReaction.name,
	ReactionCollectorApartmentBuyReaction.name
]);

async function handleCityReaction(reactionType: string, params: CityReactionParams): Promise<void> {
	const handler = CITY_REACTION_HANDLERS.get(reactionType);
	if (!handler) {
		CrowniclesLogger.error(`Unknown city reaction: ${reactionType}`);
		return;
	}
	if (await refuseCityReaction(params.player, reactionType, params.response)) {
		return;
	}
	if (MONEY_SPENDING_CITY_REACTIONS.has(reactionType) && refuseSpendingWhileInDebt(params.player, params.response)) {
		return;
	}
	await handler(params);
}

const GUILD_BUILDING_LEVEL_FIELDS: Record<GuildBuilding, "shopLevel" | "shelterLevel" | "pantryLevel" | "trainingGroundLevel"> = {
	[GuildBuilding.SHOP]: "shopLevel",
	[GuildBuilding.SHELTER]: "shelterLevel",
	[GuildBuilding.PANTRY]: "pantryLevel",
	[GuildBuilding.TRAINING_GROUND]: "trainingGroundLevel"
};

function buildCanUpgradeBuildings(guild: Guild): BuildingUpgradeEligibilityMap {
	const result = {} as BuildingUpgradeEligibilityMap;
	for (const building of Object.values(GuildBuilding)) {
		const currentLevel = guild[GUILD_BUILDING_LEVEL_FIELDS[building]];
		const upgradeCost = GuildDomainConstants.getBuildingUpgradeCost(building, currentLevel);
		if (upgradeCost === null) {
			result[building] = null;
			continue;
		}
		const requiredGuildLevel = GuildDomainConstants.getBuildingRequiredGuildLevel(building, currentLevel);
		result[building] = {
			canAfford: guild.treasury >= upgradeCost,
			meetsLevel: requiredGuildLevel === null || guild.level >= requiredGuildLevel
		};
	}
	return result;
}

type GuildFoodSnapshot = {
	food: {
		common: number;
		carnivorous: number;
		herbivorous: number;
		ultimate: number;
	};
	foodCaps: ReturnType<typeof GuildDomainConstants.getFoodCaps>;
	maxBuyableFood: ReturnType<typeof GuildDomainConstants.getMaxBuyableFood>;
};

type GuildCityContext = {
	player: Player;
	city: City;
};

function buildGuildFoodSnapshot(guild: Guild): GuildFoodSnapshot {
	const foodArray = [
		guild.commonFood,
		guild.herbivorousFood,
		guild.carnivorousFood,
		guild.ultimateFood
	] as const;
	const foodCaps = GuildDomainConstants.getFoodCaps(guild.pantryLevel);
	return {
		food: {
			common: guild.commonFood,
			carnivorous: guild.carnivorousFood,
			herbivorous: guild.herbivorousFood,
			ultimate: guild.ultimateFood
		},
		foodCaps,
		maxBuyableFood: GuildDomainConstants.getMaxBuyableFood(guild.treasury, foodArray, foodCaps)
	};
}

async function getGuildShelterPets(guild: Guild): Promise<NonNullable<ReactionCollectorCityData["guildDomain"]>["shelterPets"]> {
	const guildPetEntries = await GuildPets.getOfGuild(guild.id);
	const shelterPets = await Promise.all(guildPetEntries.map(gp => PetEntities.getById(gp.petEntityId)));
	return shelterPets.filter(pe => pe !== null).map(pe => pe!.asOwnedPet());
}

async function buildGuildDomainData(
	{
		player, city
	}: GuildCityContext,
	guild: Guild,
	foodSnapshot: GuildFoodSnapshot
): Promise<ReactionCollectorCityData["guildDomain"]> {
	if (guild.domainCityId !== city.id) {
		return undefined;
	}
	return {
		isInCity: true,
		guildName: guild.name,
		shopLevel: guild.shopLevel,
		shelterLevel: guild.shelterLevel,
		pantryLevel: guild.pantryLevel,
		trainingGroundLevel: guild.trainingGroundLevel,
		guildLevel: guild.level,
		treasury: guild.treasury,
		playerMoney: player.money,
		isChief: guild.chiefId === player.id,
		isElder: guild.elderId === player.id,
		...foodSnapshot,
		shelterPets: await getGuildShelterPets(guild),
		shelterMaxCount: GuildDomainConstants.getShelterSlots(guild.shelterLevel),
		canUpgradeBuildings: buildCanUpgradeBuildings(guild),
		canDeposit: {
			small: player.money >= GuildDomainConstants.SHOP_PRICES.SMALL_DEPOSIT,
			big: player.money >= GuildDomainConstants.SHOP_PRICES.BIG_DEPOSIT,
			huge: player.money >= GuildDomainConstants.SHOP_PRICES.HUGE_DEPOSIT
		}
	};
}

function buildGuildDomainNotaryData(
	{
		player, city
	}: GuildCityContext,
	guild: Guild
): ReactionCollectorCityData["guildDomainNotary"] {
	if (guild.chiefId !== player.id || guild.domainCityId === city.id) {
		return undefined;
	}
	const cost = guild.domainCityId
		? GuildDomainConstants.DOMAIN_RELOCATION_COST
		: GuildDomainConstants.DOMAIN_PURCHASE_COST;
	return {
		hasDomain: guild.domainCityId !== null,
		cost,
		treasury: guild.treasury,
		isChief: true,
		canAfford: guild.treasury >= cost
	};
}

/**
 * Guild food shop: available when the guild has a shop but is NOT in the domain city (where the full shop is available via the domain entrance)
 */
function buildGuildFoodShopData(
	{
		player, city
	}: GuildCityContext,
	guild: Guild,
	foodSnapshot: GuildFoodSnapshot
): ReactionCollectorCityData["guildFoodShop"] {
	if (guild.shopLevel < 1 || guild.domainCityId === city.id) {
		return undefined;
	}
	return {
		guildName: guild.name,
		...foodSnapshot,
		playerMoney: player.money,
		treasury: guild.treasury
	};
}

type GuildCityData = Pick<ReactionCollectorCityData, "guildDomain" | "guildDomainNotary" | "guildFoodShop">;

async function buildGuildCityData(guildContext: GuildCityContext): Promise<GuildCityData> {
	const guild = guildContext.player.guildId ? await Guilds.getById(guildContext.player.guildId) : null;
	if (!guild) {
		return {};
	}
	const foodSnapshot = buildGuildFoodSnapshot(guild);
	return {
		guildDomain: await buildGuildDomainData(guildContext, guild, foodSnapshot),
		guildDomainNotary: buildGuildDomainNotaryData(guildContext, guild),
		guildFoodShop: buildGuildFoodShopData(guildContext, guild, foodSnapshot)
	};
}

type CityPlayerData = {
	player: Player;
	inventory: InventorySlot[];
	materialMap: Map<number, number>;
};

type CityServicesData = Pick<ReactionCollectorCityData, "availableServices" | "enchanter" | "blacksmith" | "scrapDealer" | "royalBlacksmith">;

/**
 * The services of the city with what the player can do at each of them
 */
async function buildCityServicesData(
	{
		player, inventory, materialMap
	}: CityPlayerData,
	city: City
): Promise<CityServicesData> {
	const enchanter = await buildAvailableEnchanterData({
		inventory, player
	}, city.id);

	// Build blacksmith data if city has a blacksmith
	const blacksmith = city.hasService(CITY_SERVICES.BLACKSMITH)
		? buildBlacksmithData(inventory, materialMap, player)
		: undefined;

	const scrapDealer = city.hasService(CITY_SERVICES.SCRAP_DEALER)
		? buildScrapDealerData(inventory, player)
		: undefined;

	// Build royal blacksmith data if city has a royal blacksmith (e.g. royal castle)
	const royalBlacksmith = city.hasService(CITY_SERVICES.ROYAL_BLACKSMITH)
		? await buildRoyalBlacksmithData(inventory, materialMap, player)
		: undefined;

	return {
		availableServices: getAvailableCityServices({
			[CITY_SERVICES.BLACKSMITH]: blacksmith !== undefined,
			[CITY_SERVICES.SCRAP_DEALER]: scrapDealer !== undefined,
			[CITY_SERVICES.ROYAL_BLACKSMITH]: royalBlacksmith !== undefined,
			[CITY_SERVICES.ENCHANTER]: enchanter !== undefined,
			[CITY_SERVICES.BOSS_ARCHIVIST]: city.hasService(CITY_SERVICES.BOSS_ARCHIVIST)
		}),
		enchanter,
		blacksmith,
		scrapDealer,
		royalBlacksmith
	};
}

function buildCityShopsData(player: Player, city: City): Promise<ReactionCollectorCityData["shops"]> {
	return Promise.all((city.shops || []).map(async shopId => ({
		shopId,
		isEmpty: await isCityShopEmpty(player, shopId)
	})));
}

async function sendCityCollector(
	context: PacketContext,
	response: CrowniclesPacket[],
	player: Player,
	city: City,
	options: {
		forceSpecificEvent: number; initialMenu?: string;
	} = { forceSpecificEvent: 0 }
): Promise<void> {
	const playerInventory = await InventorySlots.getOfPlayer(player.id, true);
	const playerActiveObjects = InventorySlots.slotsToActiveObjects(playerInventory);
	const home = await Homes.getOfPlayer(player.id);
	const homeLevel = home?.getLevel() ?? null;
	const playerMaterials = await Materials.getPlayerMaterials(player.id);
	const playerData: CityPlayerData = {
		player, inventory: playerInventory, materialMap: new Map(playerMaterials.map(m => [m.materialId, m.quantity]))
	};
	const services = await buildCityServicesData({
		...playerData, inventory: splitInventorySlots(playerInventory).standardSlots
	}, city);

	const guildData = await buildGuildCityData({
		player, city
	});

	/*
	 * Apartment notary: present in every city. Lets the player buy an apartment
	 * here (if none yet) and/or claim rent from apartments owned in other cities.
	 */
	const apartmentNotary = await buildApartmentNotaryData(player, city, home, new Date());
	const lodging = await buildHomeData(playerData, {
		home, homeLevel
	}, city);
	const now = new Date();
	const notaryDebt = buildNotaryDebtData(player);
	const care = {
		home: lodging,
		...notaryDebt ? { notaryDebt } : {},
		...buildCityRestData(player, city, {
			home: lodging, weaponEnchantmentId: playerActiveObjects.weapon.itemEnchantmentId
		}, now)
	};

	const collectorData: ReactionCollectorCityData = {
		mapTypeId: MapLocationDataController.instance.getById(player.getDestinationId()!)!.type,
		mapLocationId: player.getDestinationId()!,
		...services,
		...care,
		shops: await buildCityShopsData(player, city),
		energy: {
			current: player.getCumulativeEnergy(playerActiveObjects),
			max: player.getMaxCumulativeEnergy(playerActiveObjects)
		},
		health: {
			current: player.getHealth(),
			max: player.getMaxHealth()
		},
		...guildData,
		apartmentNotary,
		minimumCityStayScore: getRewardedCityStayMinutes(player, new Date()),
		initialMenu: options.initialMenu,
		...await buildCityAlterationData(player, now, care)
	};

	if (collectorData.affectionSheet || collectorData.health.current < collectorData.health.max) {
		collectorData.doctorPrice = getDoctorPrice(player.level, city);
	}
	const collector = new ReactionCollectorCity(collectorData);

	const collectorPacket = new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1
		},
		cityCollectorEndCallback(context, player, options.forceSpecificEvent, city)
	)
		.block(player.keycloakId, BlockingConstants.REASONS.REPORT_COMMAND)
		.build();

	response.push(collectorPacket);
}

/**
 * Initiates a new player on the map
 * @param player
 */
async function initiateNewPlayerOnTheAdventure(player: Player): Promise<void> {
	await Maps.startTravel(
		player,
		MapLinkDataController.instance.getById(Constants.BEGINNING.START_MAP_LINK)!,
		getTimeFromXHoursAgo(Constants.REPORT.HOURS_USED_TO_CALCULATE_FIRST_REPORT_REWARD)
			.valueOf()
	);
	await player.save();
}

/**
 * Returns if the player reached a stopping point (= small event)
 * @param player
 * @param date
 * @returns
 */
async function needSmallEvent(player: Player, date: Date): Promise<boolean> {
	return (await TravelTime.getTravelData(player, date)).nextSmallEventTime <= date.valueOf();
}
