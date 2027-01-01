import { FromClientPacket } from "./FromClientPacket";
import { PlayerSearchPurpose } from "../objects/PlayerSearch";

/** Looks for players whose name holds a text. */
export class PlayerSearchReq extends FromClientPacket {
	public static readonly wireName = "PlayerSearchReq";

	public search!: string;

	public purpose!: PlayerSearchPurpose;
}
