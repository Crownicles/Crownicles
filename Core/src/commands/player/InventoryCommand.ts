import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Player, Players
} from "../../core/database/game/models/Player";
import {
	CommandInventoryPacketReq,
	CommandInventoryPacketRes
} from "../../../../Lib/src/packets/commands/CommandInventoryPacket";
import InventorySlot, { InventorySlots } from "../../core/database/game/models/InventorySlot";
import { Potion } from "../../data/Potion";
import { ObjectItem } from "../../data/ObjectItem";
import { InventoryInfos } from "../../core/database/game/models/InventoryInfo";
import { MainItem } from "../../data/MainItem";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { PlayerTalismansManager } from "../../core/database/game/models/PlayerTalismans";
import { Materials } from "../../core/database/game/models/Material";
import {
	Home, Homes
} from "../../core/database/game/models/Home";
import { StatValues } from "../../../../Lib/src/types/StatValues";
import { EMPTY_SLOTS_PER_CATEGORY } from "../../../../Lib/src/types/HomeFeatures";
import {
	PlayerPlantSlots, PlayerPlantSlot
} from "../../core/database/game/models/PlayerPlantSlot";
import {
	PlantId, PLANT_SLOT_TYPE
} from "../../../../Lib/src/constants/PlantConstants";
import { buildPotionDisplayPacket } from "./InventoryPotionUtils";
import { DailyConstants } from "../../../../Lib/src/constants/DailyConstants";
import { hoursToMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { isPlantInventoryLinkedToHome } from "../../core/utils/PlantDeliveryUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { splitInventorySlots } from "../../core/utils/ItemSlotUtils";
import { getSellPrice } from "../../core/utils/ItemSalePrice";
import PlayerCookingRecipe from "../../core/database/game/models/PlayerCookingRecipe";
import { PlayerSpecialItems } from "../../core/database/game/models/PlayerSpecialItem";

function buildMainItemBackups(
	items: InventorySlot[],
	maxStats: StatValues
): {
	display: ReturnType<MainItem["getDisplayPacket"]>;
	slot: number;
	sellPrice: number;
}[] {
	return items.map(item => ({
		display: (item.getItem() as MainItem).getDisplayPacket(item.itemLevel, item.itemEnchantmentId ?? undefined, maxStats),
		slot: item.slot,
		sellPrice: getSellPrice(item).price
	}));
}

function buildPotionBackups(
	items: InventorySlot[]
): {
	display: ReturnType<Potion["getDisplayPacket"]>;
	slot: number;
}[] {
	return items.map(item => ({
		display: buildPotionDisplayPacket(item),
		slot: item.slot
	}));
}

function buildObjectBackups(
	items: InventorySlot[],
	maxStats: StatValues
): {
	display: ReturnType<ObjectItem["getDisplayPacket"]>;
	slot: number;
	sellPrice: number;
}[] {
	return items.map(item => ({
		display: (item.getItem() as ObjectItem).getDisplayPacket(maxStats),
		slot: item.slot,
		sellPrice: getSellPrice(item).price
	}));
}

function getBackupItems(items: InventorySlot[], categoryCheck: (item: InventorySlot) => boolean): InventorySlot[] {
	return items.filter(item => categoryCheck(item) && !item.isEquipped() && item.itemId !== 0);
}

function buildPlantsData(
	playerPlantSlots: PlayerPlantSlot[],
	invInfo: { plantSlots: number },
	home: Home | null
): NonNullable<CommandInventoryPacketRes["data"]>["plants"] {
	if (playerPlantSlots.length === 0) {
		return undefined;
	}
	return {
		seed: playerPlantSlots.find(
			s => s.slotType === PLANT_SLOT_TYPE.SEED && s.plantId !== 0
		)?.plantId as PlantId | undefined,
		plantSlots: playerPlantSlots
			.filter(s => s.slotType === PLANT_SLOT_TYPE.PLANT && s.plantId !== 0)
			.map(s => ({
				plantId: s.plantId as PlantId,
				slot: s.slot
			})),
		maxPlantSlots: invInfo.plantSlots,
		linkedToHomeStorage: isPlantInventoryLinkedToHome(invInfo.plantSlots, home)
	};
}

/**
 * This command can return the following packets:
 * - CommandInventoryPacketRes
 * - CommandInventoryPlayerNotFound
 */
export default class InventoryCommand {
	@commandRequires(CommandInventoryPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandInventoryPacketReq): Promise<void> {
		const toCheckPlayer = await Players.getAskedPlayer(packet.askedPlayer, player);

		if (!toCheckPlayer?.hasStartedToPlay()) {
			response.push(makePacket(CommandInventoryPacketRes, {
				foundPlayer: false
			}));
			return;
		}

		response.push(makePacket(CommandInventoryPacketRes, await buildInventoryData(toCheckPlayer)));
	}
}

async function buildInventoryData(toCheckPlayer: Player): Promise<CommandInventoryPacketRes> {
	const maxStatsValues = toCheckPlayer.getMaxStatsValue();
	const {
		standardSlots: items, remedyPocket
	} = splitInventorySlots(await InventorySlots.getOfPlayer(toCheckPlayer.id, true));
	const invInfo = await InventoryInfos.getOfPlayer(toCheckPlayer.id);
	const talismans = await PlayerTalismansManager.getOfPlayer(toCheckPlayer.id);
	const playerMaterials = await Materials.getPlayerMaterials(toCheckPlayer.id);
	const home = await Homes.getOfPlayer(toCheckPlayer.id);
	const homeBonus = home?.getLevel()?.features.inventoryBonus ?? EMPTY_SLOTS_PER_CATEGORY;
	const playerPlantSlots = await PlayerPlantSlots.getOfPlayer(toCheckPlayer.id);

	const weapon = items.find(item => item.isWeapon() && item.isEquipped())!;
	const armor = items.find(item => item.isArmor() && item.isEquipped())!;
	const potion = items.find(item => item.isPotion() && item.isEquipped())!;
	const object = items.find(item => item.isObject() && item.isEquipped())!;

	const dailyBonusAvailableAt = invInfo.getLastDailyAtTimestamp() + hoursToMilliseconds(DailyConstants.TIME_BETWEEN_DAILIES);

	return {
		foundPlayer: true,
		keycloakId: toCheckPlayer.keycloakId,
		hasTalisman: talismans.hasTalisman,
		hasCloneTalisman: talismans.hasCloneTalisman,
		hasRemoteHarvestTalisman: talismans.hasRemoteHarvestTalisman,
		dailyBonusAvailableAt,
		specialItems: await PlayerSpecialItems.getOfPlayer(toCheckPlayer.id),
		hasVeilTalisman: talismans.hasVeilTalisman,
		data: {
			weapon: (weapon.getItem() as MainItem).getDisplayPacket(weapon.itemLevel, weapon.itemEnchantmentId ?? undefined, maxStatsValues),
			armor: (armor.getItem() as MainItem).getDisplayPacket(armor.itemLevel, armor.itemEnchantmentId ?? undefined, maxStatsValues),
			potion: buildPotionDisplayPacket(potion),
			...remedyPocket ? { remedyPocket: buildPotionDisplayPacket(remedyPocket) } : {},
			pendingDoses: await PlayerCookingRecipe.pendingDoseCount(toCheckPlayer.id),
			object: (object.getItem() as ObjectItem).getDisplayPacket(maxStatsValues),
			backupWeapons: buildMainItemBackups(getBackupItems(items, item => item.isWeapon()), maxStatsValues),
			backupArmors: buildMainItemBackups(getBackupItems(items, item => item.isArmor()), maxStatsValues),
			backupPotions: buildPotionBackups(getBackupItems(items, item => item.isPotion())),
			backupObjects: buildObjectBackups(getBackupItems(items, item => item.isObject()), maxStatsValues),
			slots: {
				weapons: invInfo.weaponSlots + homeBonus.weapon,
				armors: invInfo.armorSlots + homeBonus.armor,
				potions: invInfo.potionSlots + homeBonus.potion,
				objects: invInfo.objectSlots + homeBonus.object
			},
			materials: playerMaterials
				.filter(m => m.quantity > 0)
				.map(m => ({
					materialId: m.materialId,
					quantity: m.quantity
				})),
			plants: buildPlantsData(playerPlantSlots, invInfo, home)
		}
	};
}
