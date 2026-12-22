import { ReactionCollectorReactPacket } from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { packetHandler } from "../PacketHandler";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { ReactionCollectorController } from "../../utils/ReactionsCollector";
import { ChangeBlockingReasonPacket } from "../../../../../Lib/src/packets/utils/ChangeBlockingReasonPacket";
import { BlockingUtils } from "../../utils/BlockingUtils";
import {
	ReactionCollectorResetTimerPacketReq
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";
import {
	CommandReportHomeChestActionReq,
	CommandReportHomeChestInfoReq,
	CommandReportGardenHarvestReq,
	CommandReportGardenPlantReq,
	CommandReportGardenWaterReq,
	CommandReportPlantTransferReq,
	CommandReportCookingIgniteReq,
	CommandReportCookingWoodConfirmRes,
	CommandReportCookingReviveReq,
	CommandReportCookingCraftReq,
	CommandReportCookingMenuReq,
	CommandReportCookingPinReq,
	CommandReportCookingUnpinReq,
	CommandReportCookingSetSpecialtyReq,
	CommandReportCookingRemoveSpecialtyReq,
	CommandReportBossPersonalRecordsReq,
	CommandReportBossPersonalRecordsRes,
	CommandReportBossLeaderboardReq,
	CommandReportBossLeaderboardRes,
	CommandReportGuildDomainUpgradeReq,
	CommandReportFoodShopBuyReq,
	CommandReportGuildDomainDepositTreasuryReq,
	CommandReportCookingUnavailableRes,
	CommandReportFoodShopBuyErrorRes,
	CommandReportGuildDomainDepositTreasuryErrorRes,
	CommandReportGuildDomainUpgradeErrorRes,
	CommandReportHomeChestActionRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	handleChestAction
} from "../../report/ReportCityService";
import {
	handleGardenHarvest, handleGardenPlant, handleGardenWater, handlePlantTransfer, makeTransferErrorPacket
} from "../../report/ReportGardenService";
import {
	handleCookingIgnite, handleCookingWoodConfirm, handleCookingRevive, handleCookingCraft,
	handleCookingMenu, handleCookingPin, handleCookingUnpin, handleCookingSetSpecialty, handleCookingRemoveSpecialty
} from "../../report/ReportCookingService";
import {
	handleGuildDomainUpgrade
} from "../../report/ReportCityGuildDomainService";
import { handleFoodShopBuy } from "../../report/ReportCityFoodShopService";
import { handleGuildDomainDepositTreasury } from "../../report/ReportCityGuildDomainShopService";
import {
	handleHomeChestInfo, INVALID_CHEST_ACTION
} from "../../report/ReportCityChestService";
import {
	isAtGuildDomain, isAtLodging, isInOpenCity
} from "../../report/CityPresence";
import {
	isFurnaceLit, keepFurnaceLit
} from "../../cooking/LitFurnaces";
import { HomeConstants } from "../../../../../Lib/src/constants/HomeConstants";
import { GUILD_DOMAIN_ERROR } from "../../../../../Lib/src/constants/GuildDomainConstants";
import {
	CommandEquipActionReq, CommandEquipActionRes
} from "../../../../../Lib/src/packets/commands/CommandEquipPacket";
import { handleEquipAction } from "../../utils/EquipActionService";
import { LogsPveBossRecordsRequests } from "../../database/logs/requests/LogsPveBossRecordsRequests";
import Player, { Players } from "../../database/game/models/Player";
import { CityDataController } from "../../../data/City";
import { CITY_SERVICES } from "../../../../../Lib/src/constants/CityServiceConstants";
import {
	CommandGuildDomainInfoReq, CommandGuildDomainInfoRes
} from "../../../../../Lib/src/packets/commands/CommandGuildDomainPacket";
import { Guilds } from "../../database/game/models/Guild";
import { buildGuildDomainSnapshot } from "../../report/ReportGuildDomainData";
import { offerGuildFoodReimbursement } from "../../report/ReportGuildFoodReimbursement";

async function getPlayerAtBossArchivist(keycloakId: string): Promise<Player | null> {
	const player = await Players.getOrRegister(keycloakId);
	const destinationId = player.getDestinationId();
	const city = destinationId === null ? undefined : CityDataController.instance.getCityByMapId(destinationId);
	return player.insideCity && city?.hasService(CITY_SERVICES.BOSS_ARCHIVIST) ? player : null;
}

type CookingAction = (keycloakId: string) => Promise<CrowniclesPacket[]>;

async function cook(response: CrowniclesPacket[], context: PacketContext, action: CookingAction): Promise<void> {
	const keycloakId = context.keycloakId!;
	response.push(...await isAtLodging(keycloakId) ? await action(keycloakId) : [makePacket(CommandReportCookingUnavailableRes, {})]);
}

/** Cooking takes a furnace that burns, and the wood is only paid when lighting it. */
async function cookOnLitFurnace(response: CrowniclesPacket[], context: PacketContext, action: CookingAction): Promise<void> {
	await cook(response, context, keycloakId => {
		if (!isFurnaceLit(keycloakId)) {
			return Promise.resolve([makePacket(CommandReportCookingUnavailableRes, {})]);
		}
		keepFurnaceLit(keycloakId);
		return action(keycloakId);
	});
}

/** The recipes of the stations only show on a burning furnace, whatever the front end says of its own view. */
function asSeenByCore<Packet extends { fromIgnitedView: boolean }>(keycloakId: string, packet: Packet): Packet {
	return {
		...packet, fromIgnitedView: packet.fromIgnitedView && isFurnaceLit(keycloakId)
	};
}

export default class CoreHandlers {
	@packetHandler(ReactionCollectorReactPacket)
	async reactionCollector(response: CrowniclesPacket[], _context: PacketContext, packet: ReactionCollectorReactPacket): Promise<void> {
		await ReactionCollectorController.reactPacket(response, packet);
	}

	@packetHandler(ChangeBlockingReasonPacket)
	changeBlockingReason(_response: CrowniclesPacket[], context: PacketContext, packet: ChangeBlockingReasonPacket): void {
		BlockingUtils.changeBlockingReason(context.keycloakId!, packet);
	}

	@packetHandler(ReactionCollectorResetTimerPacketReq)
	reactionCollectorResetTimer(response: CrowniclesPacket[], _context: PacketContext, packet: ReactionCollectorResetTimerPacketReq): void {
		ReactionCollectorController.resetTimer(response, packet);
	}

	@packetHandler(CommandReportHomeChestInfoReq)
	async homeChestInfo(response: CrowniclesPacket[], context: PacketContext, _packet: CommandReportHomeChestInfoReq): Promise<void> {
		if (!await isAtLodging(context.keycloakId!)) {
			response.push(makePacket(CommandReportHomeChestActionRes, INVALID_CHEST_ACTION));
			return;
		}
		await handleHomeChestInfo(context.keycloakId!, response);
	}

	@packetHandler(CommandReportHomeChestActionReq)
	async homeChestAction(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportHomeChestActionReq): Promise<void> {
		if (!await isAtLodging(context.keycloakId!)) {
			response.push(makePacket(CommandReportHomeChestActionRes, INVALID_CHEST_ACTION));
			return;
		}
		await handleChestAction(context.keycloakId!, packet, response);
	}

	@packetHandler(CommandEquipActionReq)
	async equipAction(response: CrowniclesPacket[], context: PacketContext, packet: CommandEquipActionReq): Promise<void> {
		const result = await handleEquipAction(context.keycloakId!, packet);
		response.push(makePacket(CommandEquipActionRes, result));
	}

	@packetHandler(CommandReportGardenHarvestReq)
	async gardenHarvest(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportGardenHarvestReq): Promise<void> {
		await handleGardenHarvest(context.keycloakId!, packet, response);
	}

	@packetHandler(CommandReportGardenPlantReq)
	async gardenPlant(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportGardenPlantReq): Promise<void> {
		await handleGardenPlant(context.keycloakId!, packet, response);
	}

	@packetHandler(CommandReportGardenWaterReq)
	async gardenWater(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportGardenWaterReq): Promise<void> {
		response.push(await handleGardenWater(context.keycloakId!, packet));
	}

	@packetHandler(CommandReportPlantTransferReq)
	async plantTransfer(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportPlantTransferReq): Promise<void> {
		response.push(await isAtLodging(context.keycloakId!)
			? await handlePlantTransfer(context.keycloakId!, packet)
			: makeTransferErrorPacket(HomeConstants.PLANT_TRANSFER_ERRORS.INVALID));
	}

	@packetHandler(CommandReportCookingIgniteReq)
	async cookingIgnite(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingIgniteReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingIgnite(keycloakId, packet));
	}

	@packetHandler(CommandReportCookingWoodConfirmRes)
	async cookingWoodConfirm(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingWoodConfirmRes): Promise<void> {
		await cook(response, context, keycloakId => handleCookingWoodConfirm(keycloakId, packet));
	}

	@packetHandler(CommandReportCookingReviveReq)
	async cookingRevive(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingReviveReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingRevive(keycloakId, packet));
	}

	@packetHandler(CommandReportCookingCraftReq)
	async cookingCraft(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingCraftReq): Promise<void> {
		await cookOnLitFurnace(response, context, keycloakId => handleCookingCraft(keycloakId, packet, context));
	}

	@packetHandler(CommandReportCookingMenuReq)
	async cookingMenu(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingMenuReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingMenu(keycloakId, packet));
	}

	@packetHandler(CommandReportCookingPinReq)
	async cookingPin(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingPinReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingPin(keycloakId, asSeenByCore(keycloakId, packet)));
	}

	@packetHandler(CommandReportCookingUnpinReq)
	async cookingUnpin(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingUnpinReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingUnpin(keycloakId, asSeenByCore(keycloakId, packet)));
	}

	@packetHandler(CommandReportCookingSetSpecialtyReq)
	async cookingSetSpecialty(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingSetSpecialtyReq): Promise<void> {
		await cookOnLitFurnace(response, context, keycloakId => handleCookingSetSpecialty(keycloakId, packet));
	}

	@packetHandler(CommandReportCookingRemoveSpecialtyReq)
	async cookingRemoveSpecialty(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportCookingRemoveSpecialtyReq): Promise<void> {
		await cook(response, context, keycloakId => handleCookingRemoveSpecialty(keycloakId, asSeenByCore(keycloakId, packet)));
	}

	@packetHandler(CommandReportBossPersonalRecordsReq)
	async bossPersonalRecords(response: CrowniclesPacket[], context: PacketContext, _packet: CommandReportBossPersonalRecordsReq): Promise<void> {
		const player = await getPlayerAtBossArchivist(context.keycloakId!);
		response.push(makePacket(CommandReportBossPersonalRecordsRes, {
			personalRecords: player ? await LogsPveBossRecordsRequests.getPersonalRecords(player.keycloakId) : [],
			maximumTierClassIds: player ? LogsPveBossRecordsRequests.getMaximumTierClassIds() : []
		}));
	}

	@packetHandler(CommandReportBossLeaderboardReq)
	async bossLeaderboard(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportBossLeaderboardReq): Promise<void> {
		const player = await getPlayerAtBossArchivist(context.keycloakId!);
		response.push(makePacket(CommandReportBossLeaderboardRes, {
			monsterId: packet.monsterId,
			classId: packet.classId,
			entries: player ? await LogsPveBossRecordsRequests.getLeaderboard(packet.monsterId, packet.classId) : []
		}));
	}

	@packetHandler(CommandGuildDomainInfoReq)
	async guildDomainInfo(response: CrowniclesPacket[], context: PacketContext, _packet: CommandGuildDomainInfoReq): Promise<void> {
		const player = await Players.getByKeycloakId(context.keycloakId!);
		const guild = player?.guildId ? await Guilds.getById(player.guildId) : null;
		response.push(makePacket(CommandGuildDomainInfoRes, player && guild ? { data: await buildGuildDomainSnapshot(player, guild) } : {}));
	}

	@packetHandler(CommandReportGuildDomainUpgradeReq)
	async guildDomainUpgrade(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportGuildDomainUpgradeReq): Promise<void> {
		if (!await isAtGuildDomain(context.keycloakId!)) {
			response.push(makePacket(CommandReportGuildDomainUpgradeErrorRes, { error: GUILD_DOMAIN_ERROR.NOT_AUTHORIZED }));
			return;
		}
		await handleGuildDomainUpgrade(context.keycloakId!, packet, response);
	}

	@packetHandler(CommandReportFoodShopBuyReq)
	async foodShopBuy(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportFoodShopBuyReq): Promise<void> {
		if (!await isInOpenCity(context.keycloakId!)) {
			response.push(makePacket(CommandReportFoodShopBuyErrorRes, { error: GUILD_DOMAIN_ERROR.CANNOT_BUY }));
			return;
		}
		const purchase = await handleFoodShopBuy(context.keycloakId!, packet, response);
		if (purchase && context.webSocket) {
			offerGuildFoodReimbursement(purchase, context, response);
		}
	}

	@packetHandler(CommandReportGuildDomainDepositTreasuryReq)
	async guildDomainDepositTreasury(response: CrowniclesPacket[], context: PacketContext, packet: CommandReportGuildDomainDepositTreasuryReq): Promise<void> {
		// The guild is paid back for its food wherever it was bought, any other deposit is made at the domain
		const allowed = packet.isReimburse ? await isInOpenCity(context.keycloakId!) : await isAtGuildDomain(context.keycloakId!);
		if (!allowed) {
			response.push(makePacket(CommandReportGuildDomainDepositTreasuryErrorRes, { error: GUILD_DOMAIN_ERROR.NOT_AUTHORIZED }));
			return;
		}
		await handleGuildDomainDepositTreasury(context.keycloakId!, packet, response);
	}
}
