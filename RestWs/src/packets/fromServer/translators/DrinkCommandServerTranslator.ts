import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandDrinkCancelDrink,
	CommandDrinkNoAvailablePotion,
	CommandDrinkPacketRes,
	CommandDrinkUselessRemedy
} from "../../../../../Lib/src/packets/commands/CommandDrinkPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	DrinkRes, DrinkUselessRemedy
} from "../../../../../WsPackets/src/fromServer/drink/DrinkRes";
import { DrinkCancel } from "../../../../../WsPackets/src/fromServer/drink/DrinkCancel";
import { DrinkNoAvailablePotion } from "../../../../../WsPackets/src/fromServer/drink/DrinkNoAvailablePotion";

export default class DrinkCommandServerTranslator {
	@fromServerTranslator(CommandDrinkPacketRes, DrinkRes)
	public static translate(_context: PacketContext, packet: CommandDrinkPacketRes): Promise<DrinkRes> {
		return asyncMakeFromServerPacket(DrinkRes, {
			value: packet.value,
			itemNature: packet.itemNature,
			...packet.remedyDoses === undefined ? {} : { remedyDoses: packet.remedyDoses },
			...packet.healthAffectionShare ? { healthAffectionShare: packet.healthAffectionShare } : {},
			...packet.relief ? { relief: packet.relief } : {}
		});
	}

	@fromServerTranslator(CommandDrinkUselessRemedy, DrinkUselessRemedy)
	public static translateUselessRemedy(_context: PacketContext, _packet: CommandDrinkUselessRemedy): Promise<DrinkUselessRemedy> {
		return asyncMakeFromServerPacket(DrinkUselessRemedy, {});
	}

	@fromServerTranslator(CommandDrinkCancelDrink, DrinkCancel)
	public static translateCancel(_context: PacketContext, _packet: CommandDrinkCancelDrink): Promise<DrinkCancel> {
		return asyncMakeFromServerPacket(DrinkCancel, {});
	}

	@fromServerTranslator(CommandDrinkNoAvailablePotion, DrinkNoAvailablePotion)
	public static translateNoAvailablePotion(_context: PacketContext, _packet: CommandDrinkNoAvailablePotion): Promise<DrinkNoAvailablePotion> {
		return asyncMakeFromServerPacket(DrinkNoAvailablePotion, {});
	}
}
