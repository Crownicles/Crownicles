import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandPlayerSearchPacketReq, CommandPlayerSearchPacketRes
} from "../../../../Lib/src/packets/commands/CommandPlayerSearchPacket";
import {
	Player, Players
} from "../../core/database/game/models/Player";
import { getObstacle } from "../../core/utils/PlayerObstacles";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import {
	PLAYER_SEARCH_PURPOSES, PlayerSearchConstants
} from "../../../../Lib/src/constants/PlayerSearchConstants";

export default class PlayerSearchCommand {
	@commandRequires(CommandPlayerSearchPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandPlayerSearchPacketReq): Promise<void> {
		const playing = new Map((await Players.getStartedByKeycloakIds(packet.keycloakIds)).map(found => [found.keycloakId, found]));
		const withSelf = packet.purpose === PLAYER_SEARCH_PURPOSES.PROFILE;
		const candidates = packet.keycloakIds
			.map(keycloakId => playing.get(keycloakId))
			.filter(found => found !== undefined)
			.filter(found => withSelf || found.id !== player.id)
			.slice(0, PlayerSearchConstants.MAX_RESULTS);

		response.push(makePacket(CommandPlayerSearchPacketRes, {
			players: candidates.map(found => {
				const obstacle = getObstacle(packet.purpose, found, player);
				return {
					keycloakId: found.keycloakId,
					level: found.level,
					classId: found.class,
					...obstacle ? { obstacle } : {},
					...found.id === player.id ? { self: true } : {}
				};
			})
		}));
	}
}
