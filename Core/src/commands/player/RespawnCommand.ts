import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import { CommandRespawnPacketReq } from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { respawnPlayer } from "../../core/death/Respawn";

export default class RespawnCommand {
	/**
	 * Respawn the player
	 * @param response
	 * @param player
	 */
	@commandRequires(CommandRespawnPacketReq, {
		action: BLOCKABLE_ACTIONS.RESPAWN,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player): Promise<void> {
		await respawnPlayer(player, response);
	}
}
