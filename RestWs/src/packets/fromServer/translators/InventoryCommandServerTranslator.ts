import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandInventoryPacketRes } from "../../../../../Lib/src/packets/commands/CommandInventoryPacket";
import { InventoryRes } from "../../../../../WsPackets/src/fromServer/inventory/InventoryRes";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { presentFields } from "../PresentFields";

/** What a player owns beyond their items, told only when the server knows it. */
const OPTIONAL_INVENTORY_FIELDS = [
	"hasTalisman",
	"hasCloneTalisman",
	"hasRemoteHarvestTalisman",
	"hasVeilTalisman",
	"specialItems",
	"dailyBonusAvailableAt"
] as const satisfies (keyof CommandInventoryPacketRes)[];

type InventoryContent = NonNullable<InventoryRes["data"]>;

function inventoryContent(data: NonNullable<CommandInventoryPacketRes["data"]>): InventoryContent {
	return {
		armor: data.armor,
		weapon: data.weapon,
		potion: data.potion,
		pendingDoses: data.pendingDoses,
		object: data.object,
		backupArmors: data.backupArmors,
		backupWeapons: data.backupWeapons,
		backupPotions: data.backupPotions,
		backupObjects: data.backupObjects,
		slots: data.slots,
		materials: data.materials,
		...presentFields(data, ["remedyPocket", "plants"])
	};
}

export default class InventoryCommandServerTranslator {
	@fromServerTranslator(CommandInventoryPacketRes, InventoryRes)
	public static translate(_context: PacketContext, packet: CommandInventoryPacketRes): Promise<InventoryRes> {
		return asyncMakeFromServerPacket(InventoryRes, {
			foundPlayer: packet.foundPlayer,
			...packet.data ? { data: inventoryContent(packet.data) } : {},
			...presentFields(packet, OPTIONAL_INVENTORY_FIELDS)
		});
	}
}
