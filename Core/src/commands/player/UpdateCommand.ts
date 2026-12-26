import {
	CommandUpdatePacketReq, CommandUpdatePacketRes
} from "../../../../Lib/src/packets/commands/CommandUpdatePacket";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { version } from "../../../package.json";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class UpdateCommand {
	@commandRequires(CommandUpdatePacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	execute(response: CrowniclesPacket[]): void {
		response.push(makePacket(CommandUpdatePacketRes, {
			coreVersion: process.env.npm_package_version ?? version
		}));
	}
}
