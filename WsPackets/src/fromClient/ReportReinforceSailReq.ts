import { FromClientPacket } from "./FromClientPacket";

/** Asks to reinforce the sail of the boat leaving the island: Core answers with a confirmation naming the materials. */
export class ReportReinforceSailReq extends FromClientPacket {
	public static readonly wireName = "ReportReinforceSailReq";
}
