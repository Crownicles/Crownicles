import { FromClientPacket } from "./FromClientPacket";

export class PetTransferReq extends FromClientPacket {
	public static readonly wireName = "PetTransferReq";
}
export class PetFreeReq extends FromClientPacket {
	public static readonly wireName = "PetFreeReq";
}
export class PetSellReq extends FromClientPacket {
	public static readonly wireName = "PetSellReq";

	rank!: number;

	price!: number;
}

/** Offers the pet to a player found by their name, through the opaque handle the search sent with them. */
export class PetSellToPlayerReq extends FromClientPacket {
	public static readonly wireName = "PetSellToPlayerReq";

	public playerRef!: string;

	public price!: number;
}
export class GuildShelterReq extends FromClientPacket {
	public static readonly wireName = "GuildShelterReq";
}
