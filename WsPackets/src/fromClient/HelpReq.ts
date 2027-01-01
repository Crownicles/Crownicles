import { FromClientPacket } from "./FromClientPacket";

/** The player opened the help, which the campaign counts. Core answers nothing, except the missions it completes. */
export class HelpReq extends FromClientPacket {
	public static readonly wireName = "HelpReq";
}
