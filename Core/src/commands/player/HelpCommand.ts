import { packetHandler } from "../../core/packetHandlers/PacketHandler";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandHelpPacketReq } from "../../../../Lib/src/packets/commands/CommandHelpPacket";
import { Players } from "../../core/database/game/models/Player";
import { MissionsController } from "../../core/missions/MissionsController";
import { withLockedPlayerAndMissionsSafe } from "../../core/utils/withLockedPlayerAndMissionsSafe";

export default class HelpCommand {
	/**
	 * Count the help command for the campaign. The bot already displayed the help: a player who never started is not registered
	 * for reading it, and the command never answers with an error
	 */
	@packetHandler(CommandHelpPacketReq)
	async execute(response: CrowniclesPacket[], context: PacketContext): Promise<void> {
		const player = context.keycloakId ? await Players.getByKeycloakId(context.keycloakId) : null;
		if (!player || player.banned) {
			return;
		}
		await withLockedPlayerAndMissionsSafe(player, "help command", async lockedPlayer => {
			await MissionsController.update(lockedPlayer, response, { missionId: "commandHelp" });
		});
	}
}
