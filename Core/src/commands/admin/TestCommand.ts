import { botConfig } from "../../bootstrap";
import { CommandTestPacketReq } from "../../../../Lib/src/packets/commands/CommandTestPacket";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { executeAndDisplayTestCommands } from "../../core/testCommands/TestCommandRunner";
import { Player } from "../../core/database/game/models/Player";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class TestCommand {
	// Don't use adminCommand there because we need all the checks for the player
	@commandRequires(CommandTestPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandTestPacketReq, context: PacketContext): Promise<void> {
		if (!botConfig.TEST_MODE) {
			return;
		}

		let testCommands: string[];
		try {
			testCommands = packet.command?.split(" && ") ?? ["list"];
		}
		catch {
			testCommands = ["list"];
		}

		await executeAndDisplayTestCommands(testCommands, {
			player, response, context
		});
	}
}
