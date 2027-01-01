import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { TestAiResult } from "../../types/TestAiResult";
import {
	TestAiError, TestAiOrigin
} from "../../constants/TestAiConstants";

/**
 * Ask the test commands reaching the state the player describes in free text
 */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandTestAiPacketReq extends CrowniclesPacket {
	request!: string;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandTestAiErrorPacketRes extends CrowniclesPacket {
	error!: TestAiError;

	/**
	 * Why no command was suggested, or the commands the game refused
	 */
	details!: string;

	origin!: TestAiOrigin;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandTestAiAcceptPacketRes extends CrowniclesPacket {
	results!: TestAiResult[];
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandTestAiRefusePacketRes extends CrowniclesPacket {
}

/**
 * The previous suggestion is dropped, Opus prepares another one
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandTestAiOpusPacketRes extends CrowniclesPacket {
}
