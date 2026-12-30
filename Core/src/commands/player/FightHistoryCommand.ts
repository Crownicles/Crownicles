import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CommandFightHistoryPacketReq,
	CommandFightHistoryPacketRes
} from "../../../../Lib/src/packets/commands/CommandFightHistoryPacket";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../../core/database/game/models/Player";
import { LogsFightHistoryRequests } from "../../core/database/logs/requests/LogsFightHistoryRequests";
import { getKingGuardFightStats } from "../../core/fights/kingGuards/KingGuardStats";
import { MissionsController } from "../../core/missions/MissionsController";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class FightHistoryCommand {
	@commandRequires(CommandFightHistoryPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE,
		level: FightConstants.REQUIRED_LEVEL
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandFightHistoryPacketRes, _context: PacketContext): Promise<void> {
		const [history, kingGuardStats] = await Promise.all([
			LogsFightHistoryRequests.getFightHistory(player.keycloakId, FightConstants.HISTORY_LIMIT),
			getKingGuardFightStats(player)
		]);
		response.push(makePacket(CommandFightHistoryPacketRes, {
			history,
			...kingGuardStats ? { kingGuardStats } : {}
		}));

		// Update the mission for using the fighthistory command
		await MissionsController.update(player, response, { missionId: "commandFightHistory" });
	}
}
