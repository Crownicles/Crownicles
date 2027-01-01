import { packetHandler } from "../PacketHandler";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorCreationPacket,
	ReactionCollectorEnded
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { CommandGetCurrentReactionCollectorsPacketRes } from "../../../../Lib/src/packets/commands/CommandGetCurrentReactionCollectorsPacket";
import { ReactionCollectorBigEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import {
	chooseDestinationCollector,
	createBigEventCollector
} from "../../commands/player/ReportCommand";
import { handleStartPveFight } from "../../commands/player/report/pveFight/PveFightHandlers";
import { ReactionCollectorReinforceSailData } from "../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { createReinforceSailCollector } from "../../commands/player/report/reinforceSail/ReinforceSailHandlers";
import { createUseTokensCollector } from "../../commands/player/report/useTokens/UseTokensHandlers";
import { createTokenMerchantCollector } from "../../commands/player/report/tokenMerchant/TokenMerchantHandlers";
import { ReactionCollectorChooseDestinationData } from "../../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import { ReactionCollectorUseTokensData } from "../../../../Lib/src/packets/interaction/ReactionCollectorUseTokens";
import { ReactionCollectorTokenMerchantData } from "../../../../Lib/src/packets/interaction/ReactionCollectorTokenMerchant";
import { ReactionCollectorGoToPVEIslandData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import { goToPVEIslandCollector } from "../../smallEvents/goToPVEIsland";
import { ReactionCollectorLotteryData } from "../../../../Lib/src/packets/interaction/ReactionCollectorLottery";
import { lotteryCollector } from "../../smallEvents/lottery";
import {
	ReactionCollectorPetFreeData,
	ReactionCollectorPetFreeSelectionData,
	ReactionCollectorPetFreeShelterConfirmData
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPetFree";
import {
	createPetFreeCollector,
	createPetFreeSelectionCollector,
	createPetFreeShelterConfirmCollector
} from "../../commands/pet/PetFreeCommand";
import { ReactionCollectorInteractOtherPlayersPoorData } from "../../../../Lib/src/packets/interaction/ReactionCollectorInteractOtherPlayers";
import { interactOtherPlayersCollector } from "../../smallEvents/interactOtherPlayers";
import { ReactionCollectorLimogesData } from "../../../../Lib/src/packets/interaction/ReactionCollectorLimoges";
import { limogesCollector } from "../../smallEvents/limoges";
import { ReactionCollectorWitchData } from "../../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import { witchCollector } from "../../smallEvents/witch";
import { ReactionCollectorItemChoiceData } from "../../../../Lib/src/packets/interaction/ReactionCollectorItemChoice";
import {
	itemAcceptCollector, itemChoiceCollector
} from "../../inventory/ItemCollectors";
import { ReactionCollectorItemAcceptData } from "../../../../Lib/src/packets/interaction/ReactionCollectorItemAccept";
import { ReactionCollectorGuildCreateData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildCreate";
import { createGuildCreateCollector } from "../../commands/guild/GuildCreateCommand";
import { ReactionCollectorGuildInviteData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildInvite.js";
import { createGuildInviteCollector } from "../../commands/guild/GuildInviteCommand.js";
import { ReactionCollectorShopData } from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	shopCollector, shopInventoryExtensionCollector
} from "../../utils/ShopDisplayUtils";
import { ReactionCollectorBuyCategorySlotData } from "../../../../Lib/src/packets/interaction/ReactionCollectorBuyCategorySlot";
import { ReactionCollectorCartData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCart";
import { cartCollector } from "../../smallEvents/cart";
import { ReactionCollectorFightPetData } from "../../../../Lib/src/packets/interaction/ReactionCollectorFightPet";
import { fightPetCollector } from "../../smallEvents/fightPet";
import { ReactionCollectorGuildKickData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildKick";
import { createGuildKickCollector } from "../../commands/guild/GuildKickCommand";
import { ReactionCollectorGobletsGameData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGobletsGame";
import { gobletsGameCollector } from "../../smallEvents/gobletsGame";
import { createUnlockCollector } from "../../commands/player/UnlockCommand";
import { ReactionCollectorUnlockData } from "../../../../Lib/src/packets/interaction/ReactionCollectorUnlock";
import { ReactionCollectorRespawnData } from "../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { createRespawnCollector } from "../../commands/player/RespawnCommand";
import { smallShopCollector } from "../../smallEvents/shop";
import { epicItemShopCollector } from "../../smallEvents/epicItemShop";
import { ReactionCollectorPetFoodSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetFoodSmallEvent";
import { petFoodCollector } from "../../smallEvents/petFood";
import { ReactionCollectorBadPetSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorBadPetSmallEvent";
import { badPetCollector } from "../../smallEvents/badPet";
import { ReactionCollectorEpicShopSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorEpicShopSmallEvent";
import { ReactionCollectorShopSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorShopSmallEvent";
import { ReactionCollectorSkipMissionShopItemData } from "../../../../Lib/src/packets/interaction/ReactionCollectorSkipMissionShopItem";
import { skipMissionShopItemCollector } from "../../commands/mission/MissionShop";
import { createGuildElderCollector } from "../../commands/guild/GuildElderCommand";
import { ReactionCollectorGuildElderData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildElder";
import {
	createFightCollector, handleCommandFightActionChoose
} from "../../commands/player/FightCommand";
import { ReactionCollectorFightData } from "../../../../Lib/src/packets/interaction/ReactionCollectorFight";
import { ReactionCollectorGuildLeaveData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildLeave";
import { createGuildLeaveCollector } from "../../commands/guild/GuildLeaveCommand";
import { ReactionCollectorGuildElderRemoveData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildElderRemove";
import { createGuildElderRemoveCollector } from "../../commands/guild/GuildElderRemoveCommand";
import { ReactionCollectorGuildDescriptionData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGuildDescription";
import { createGuildDescriptionCollector } from "../../commands/guild/GuildDescriptionCommand";
import { ReactionCollectorDrinkData } from "../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import { drinkAcceptCollector } from "../../commands/player/DrinkCommand";
import { ReactionCollectorPetSellData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetSell";
import { createPetSellCollector } from "../../commands/pet/PetSellCommand";
import { Collector } from "discord.js";
import { ReactionCollectorStopPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorStopPacket";
import { ReactionCollectorResetTimerPacketRes } from "../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";
import { ReactionCollectorChangeClassData } from "../../../../Lib/src/packets/interaction/ReactionCollectorChangeClass";
import { handleChangeClassReactionCollector } from "../../commands/player/ClassesCommand";
import { ReactionCollectorDefensePersonalityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorDefensePersonality";
import { createDefensePersonalityCollector } from "../../commands/player/DefenseCommand";
import { ReactionCollectorSellData } from "../../../../Lib/src/packets/interaction/ReactionCollectorSell";
import { handleSellReactionCollector } from "../../commands/player/SellCommand";
import { ReactionCollectorFightChooseActionData } from "../../../../Lib/src/packets/interaction/ReactionCollectorFightChooseAction";
import { handlePetTransferReactionCollector } from "../../commands/pet/PetTransferCommand";
import { ReactionCollectorPetTransferData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetTransfer";
import { ReactionCollectorPetFeedWithGuildData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetFeedWithGuild";
import {
	handleCommandPetFeedWithGuildCollector,
	handleCommandPetFeedWithoutGuildCollector
} from "../../commands/pet/PetFeedCommand";
import { ReactionCollectorPetFeedWithoutGuildData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetFeedWithoutGuild";
import { createJoinBoatCollector } from "../../commands/player/JoinBoatCommand";
import { ReactionCollectorJoinBoatData } from "../../../../Lib/src/packets/interaction/ReactionCollectorJoinBoat";
import { ReactionCollectorPveFightData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPveFight";
import { handleClassicError } from "../../utils/ErrorUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	CrowniclesDiscordMetrics, DISCORD_MONITORED_CACHES
} from "../../bot/CrowniclesDiscordMetrics";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { ReportCityMenu } from "../../commands/player/report/ReportCityMenu";
import { ReactionCollectorDailyBonusData } from "../../../../Lib/src/packets/interaction/ReactionCollectorDailyBonus";
import { handleDailyBonusCollector } from "../../commands/player/DailyBonusCommand";
import { ReactionCollectorPetExpeditionData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetExpedition";
import { ReactionCollectorPetExpeditionChoiceData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetExpeditionChoice";
import { ReactionCollectorPetExpeditionFinishedData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetExpeditionFinished";
import {
	createPetExpeditionCollector,
	createPetExpeditionChoiceCollector,
	createPetExpeditionFinishedCollector
} from "../../commands/pet/expedition/PetExpeditionCollectors";
import { ReactionCollectorAltarData } from "../../../../Lib/src/packets/interaction/ReactionCollectorAltar";
import { altarCollector } from "../../smallEvents/altar";
import { ReactionCollectorEquipData } from "../../../../Lib/src/packets/interaction/ReactionCollectorEquip";
import { equipCollector } from "../../commands/player/EquipCommand";
import { ReactionCollectorGardenerData } from "../../../../Lib/src/packets/interaction/ReactionCollectorGardener";
import { gardenerCollector } from "../../smallEvents/gardener";
import { ReactionCollectorRecipeShopSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorRecipeShopSmallEvent";
import { recipeShopCollector } from "../../smallEvents/recipeShop";
import { ReactionCollectorArenaVeteranDuelData } from "../../../../Lib/src/packets/interaction/ReactionCollectorArenaVeteranDuel";
import { arenaVeteranDuelCollector } from "../../smallEvents/arenaVeteran";

// Needed because we need to accept any parameter
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ReactionCollectorReturnType = Collector<any, any, any>[];

export type ReactionCollectorReturnTypeOrNull = ReactionCollectorReturnType | null;

export default class ReactionCollectorHandler {
	private static collectorsCache: Map<string, ReactionCollectorReturnType> = new Map();

	static {
		CrowniclesDiscordMetrics.registerCacheSize(DISCORD_MONITORED_CACHES.REACTION_COLLECTORS, () => ReactionCollectorHandler.collectorsCache.size);
	}

	/**
	 * Registry of collector handlers. Uses `any` for generic parameters because TypeScript's
	 * contravariance on function parameters prevents storing handlers with specific packet types
	 * in a map expecting the base type. Type safety is ensured within each individual handler.
	 */
	static collectorMap: Map<
		string,
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(context: PacketContext, packet: ReactionCollectorCreationPacket<any, any>) => Promise<ReactionCollectorReturnTypeOrNull>
	>;

	static initCollectorMap(): void {
		ReactionCollectorHandler.collectorMap = new Map();
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorBigEventData.name, createBigEventCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorChooseDestinationData.name, chooseDestinationCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGoToPVEIslandData.name, goToPVEIslandCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorJoinBoatData.name, createJoinBoatCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFreeData.name, createPetFreeCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFreeSelectionData.name, createPetFreeSelectionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFreeShelterConfirmData.name, createPetFreeShelterConfirmCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildCreateData.name, createGuildCreateCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildKickData.name, createGuildKickCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildDescriptionData.name, createGuildDescriptionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildElderData.name, createGuildElderCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildElderRemoveData.name, createGuildElderRemoveCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildLeaveData.name, createGuildLeaveCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorLotteryData.name, lotteryCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorInteractOtherPlayersPoorData.name, interactOtherPlayersCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorWitchData.name, witchCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorItemChoiceData.name, itemChoiceCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorItemAcceptData.name, itemAcceptCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorShopData.name, shopCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorBuyCategorySlotData.name, shopInventoryExtensionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorCartData.name, cartCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorFightPetData.name, fightPetCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGuildInviteData.name, createGuildInviteCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGobletsGameData.name, gobletsGameCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorUnlockData.name, createUnlockCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorRespawnData.name, createRespawnCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorShopSmallEventData.name, smallShopCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFoodSmallEventData.name, petFoodCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorBadPetSmallEventData.name, badPetCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorEpicShopSmallEventData.name, epicItemShopCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorSkipMissionShopItemData.name, skipMissionShopItemCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorFightData.name, createFightCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorDrinkData.name, drinkAcceptCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetSellData.name, createPetSellCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorChangeClassData.name, handleChangeClassReactionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorDefensePersonalityData.name, createDefensePersonalityCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorSellData.name, handleSellReactionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorFightChooseActionData.name, handleCommandFightActionChoose);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetTransferData.name, handlePetTransferReactionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFeedWithGuildData.name, handleCommandPetFeedWithGuildCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetFeedWithoutGuildData.name, handleCommandPetFeedWithoutGuildCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPveFightData.name, handleStartPveFight);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorCityData.name, ReportCityMenu.handleCityCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorDailyBonusData.name, handleDailyBonusCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorLimogesData.name, limogesCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetExpeditionData.name, createPetExpeditionCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetExpeditionChoiceData.name, createPetExpeditionChoiceCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorPetExpeditionFinishedData.name, createPetExpeditionFinishedCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorUseTokensData.name, createUseTokensCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorReinforceSailData.name, createReinforceSailCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorTokenMerchantData.name, createTokenMerchantCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorAltarData.name, altarCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorEquipData.name, equipCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorGardenerData.name, gardenerCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorRecipeShopSmallEventData.name, recipeShopCollector);
		ReactionCollectorHandler.collectorMap.set(ReactionCollectorArenaVeteranDuelData.name, arenaVeteranDuelCollector);
	}

	@packetHandler(ReactionCollectorCreationPacket)
	async collectorCreation(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<void> {
		if (!ReactionCollectorHandler.collectorMap) {
			ReactionCollectorHandler.initCollectorMap();
		}
		const collector = ReactionCollectorHandler.collectorMap.get(packet.data.type);
		if (!collector) {
			CrowniclesLogger.error("Unknown collector type", { type: packet.data.type });
			await handleClassicError(context, "error:aDevMessedUp");
			return;
		}
		const createdCollector = await collector(context, packet);

		if (createdCollector) {
			ReactionCollectorHandler.registerCollectors(packet.id, createdCollector);
		}
	}

	/**
	 * Keep the collectors until Core stops them, but forget them as soon as they all ended on their own:
	 * otherwise a lost or late stop packet would retain them, and the interactions they capture, forever
	 */
	private static registerCollectors(id: string, collectors: ReactionCollectorReturnType): void {
		ReactionCollectorHandler.collectorsCache.set(id, collectors);
		const forgetIfAllEnded = (): void => {
			if (ReactionCollectorHandler.collectorsCache.get(id) === collectors && collectors.every(c => c.ended)) {
				ReactionCollectorHandler.collectorsCache.delete(id);
			}
		};
		for (const c of collectors) {
			c.once("end", forgetIfAllEnded);
		}
		forgetIfAllEnded();
	}

	/**
	 * Apply Core's decision to every Discord collector of a Core collector still running. A missing cache entry is
	 * expected when the collectors already ended on their own before Core's packet arrived.
	 * @param collectorId
	 * @param received What Core sent, as the logs name it
	 * @param action
	 */
	private static forEachRunningCollector(collectorId: string, received: string, action: (collector: ReactionCollectorReturnType[number]) => void): void {
		const collectors = ReactionCollectorHandler.collectorsCache.get(collectorId);
		if (!collectors) {
			CrowniclesLogger.debug(`${received} received for collector with ID ${collectorId} but no collector was found with this ID`);
			return;
		}
		collectors.forEach(c => {
			if (c.ended) {
				CrowniclesLogger.warn(`${received} received for collector with ID ${collectorId} but collector was already stopped`);
				return;
			}
			action(c);
		});
	}

	@packetHandler(ReactionCollectorStopPacket)
	async collectorStop(_context: PacketContext, packet: ReactionCollectorStopPacket): Promise<void> {
		ReactionCollectorHandler.forEachRunningCollector(packet.id, "Collector stop", c => c.stop());
		ReactionCollectorHandler.collectorsCache.delete(packet.id);
		await Promise.resolve();
	}

	@packetHandler(ReactionCollectorEnded)
	async collectorEnded(_context: PacketContext, _packet: ReactionCollectorEnded): Promise<void> {
		// Ignore
	}

	@packetHandler(ReactionCollectorResetTimerPacketRes)
	async collectorResetTimer(_context: PacketContext, packet: ReactionCollectorResetTimerPacketRes): Promise<void> {
		ReactionCollectorHandler.forEachRunningCollector(packet.reactionCollectorId, "Collector reset timer", c => c.resetTimer({
			time: packet.endTime - Date.now()
		}));
		await Promise.resolve();
	}

	@packetHandler(CommandGetCurrentReactionCollectorsPacketRes)
	async getCurrentReactionCollectorsRes(_context: PacketContext, _packet: CommandGetCurrentReactionCollectorsPacketRes): Promise<void> {
		/*
		 * This packet is only useful to the mobile app, which restores its reaction collectors on reconnection.
		 * On Discord the collectors live in the process memory, so there is nothing to restore.
		 */
	}
}
