import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import {
	CommandRespawnErrorAlreadyAlive, CommandRespawnPacketReq, CommandRespawnWaitPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import {
	getRespawnPreview, isFullyRecovered, respawnPlayer
} from "../../core/death/Respawn";
import { ReactionCollectorRespawn } from "../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";

/**
 * Come back now, or keep resting: the health /respawn gives back grows until it is whole
 */
function getEndCallback(player: Player, fullRecoveryAt: number): EndCallback {
	return async (collector, response): Promise<void> => {
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.RESPAWN);
		if (collector.getFirstReaction()?.reaction.type === ReactionCollectorAcceptReaction.name) {
			await respawnPlayer(player, response);
			return;
		}
		response.push(makePacket(CommandRespawnWaitPacketRes, { fullRecoveryAt }));
	};
}

export default class RespawnCommand {
	/**
	 * Respawn the player. A player who has not rested long enough to come back with their whole health chooses first
	 * between coming back now and resting longer
	 * @param response
	 * @param player
	 * @param _packet
	 * @param context
	 */
	@commandRequires(CommandRespawnPacketReq, {
		action: BLOCKABLE_ACTIONS.RESPAWN,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandRespawnPacketReq, context: PacketContext): Promise<void> {
		const now = new Date();
		if (!player.isDead()) {
			response.push(makePacket(CommandRespawnErrorAlreadyAlive, {}));
			return;
		}
		if (isFullyRecovered(player, now)) {
			await respawnPlayer(player, response);
			return;
		}
		const preview = await getRespawnPreview(player, now);
		const collectorPacket = new ReactionCollectorInstance(
			new ReactionCollectorRespawn(preview),
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			getEndCallback(player, preview.fullRecoveryAt)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.RESPAWN)
			.build();
		response.push(collectorPacket);
	}
}
