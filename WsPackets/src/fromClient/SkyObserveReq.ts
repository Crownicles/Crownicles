import { FromClientPacket } from "./FromClientPacket";

/** The player looks at the sky through their telescope. */
export class SkyObserveReq extends FromClientPacket {
	public static readonly wireName = "SkyObserveReq";
}
