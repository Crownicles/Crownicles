import { packetHandler } from "../../../PacketHandler";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiRefusePacketRes
} from "../../../../../../Lib/src/packets/commands/CommandTestAiPacket";
import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	handleCommandTestAiAcceptPacketRes, handleCommandTestAiErrorPacketRes, handleCommandTestAiRefusePacketRes
} from "../../../../commands/admin/TestAiCommand";

export default class TestAiCommandPacketHandlers {
	@packetHandler(CommandTestAiErrorPacketRes)
	async testAiErrorRes(context: PacketContext, packet: CommandTestAiErrorPacketRes): Promise<void> {
		await handleCommandTestAiErrorPacketRes(packet, context);
	}

	@packetHandler(CommandTestAiAcceptPacketRes)
	async testAiAcceptRes(context: PacketContext, packet: CommandTestAiAcceptPacketRes): Promise<void> {
		await handleCommandTestAiAcceptPacketRes(packet, context);
	}

	@packetHandler(CommandTestAiRefusePacketRes)
	async testAiRefuseRes(context: PacketContext, _packet: CommandTestAiRefusePacketRes): Promise<void> {
		await handleCommandTestAiRefusePacketRes(context);
	}
}
