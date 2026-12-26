import { FromClientPacket } from "./FromClientPacket";

export class RespawnReq extends FromClientPacket {
	public static readonly wireName = "RespawnReq";
}
export class UnlockReq extends FromClientPacket {
	public static readonly wireName = "UnlockReq";

	rank!: number;
}

/** Frees a player found by their name, through the opaque handle the search sent with them. */
export class UnlockPlayerReq extends FromClientPacket {
	public static readonly wireName = "UnlockPlayerReq";

	public playerRef!: string;
}
export class JoinBoatReq extends FromClientPacket {
	public static readonly wireName = "JoinBoatReq";
}
export class VersionReq extends FromClientPacket {
	public static readonly wireName = "VersionReq";
}
