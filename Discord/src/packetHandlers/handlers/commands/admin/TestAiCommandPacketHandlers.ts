import { packetHandler } from "../../../PacketHandler";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiOpusPacketRes, CommandTestAiRefusePacketRes
} from "../../../../../../Lib/src/packets/commands/CommandTestAiPacket";
import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	handleCommandTestAiAcceptPacketRes,
	handleCommandTestAiErrorPacketRes,
	handleCommandTestAiOpusPacketRes,
	handleCommandTestAiRefusePacketRes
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

	@packetHandler(CommandTestAiOpusPacketRes)
	async testAiOpusRes(context: PacketContext, _packet: CommandTestAiOpusPacketRes): Promise<void> {
		await handleCommandTestAiOpusPacketRes(context);
	}

	@packetHandler(CommandTestAiRefusePacketRes)
	async testAiRefuseRes(context: PacketContext, _packet: CommandTestAiRefusePacketRes): Promise<void> {
		await handleCommandTestAiRefusePacketRes(context);
	}
}
