import { FromClientPacket } from "./FromClientPacket";

/** Wakes up before the end of the sleep: the journey goes on, the player is tired. */
export class WakeUpReq extends FromClientPacket {
	public static readonly wireName = "WakeUpReq";
}

/** Sets off again on sore feet, for health: the journey goes on, the player is slow. */
export class SetOffReq extends FromClientPacket {
	public static readonly wireName = "SetOffReq";
}
