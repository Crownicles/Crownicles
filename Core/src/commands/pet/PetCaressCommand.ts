import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../../core/database/game/models/Player";
import {
	CommandPetCaressPacketReq, CommandPetCaressPacketRes
} from "../../../../Lib/src/packets/commands/CommandPetPacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { MissionsController } from "../../core/missions/MissionsController";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class PetCaressCommand {
	@commandRequires(CommandPetCaressPacketReq, {
		action: BLOCKABLE_ACTIONS.PET_HANDLING,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandPetCaressPacketReq): Promise<void> {
		await MissionsController.update(player, response, { missionId: "petCaress" });
		response.push(makePacket(CommandPetCaressPacketRes, {}));
	}
}
