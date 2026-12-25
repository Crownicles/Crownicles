import { FromServerPacket } from "../FromServerPacket";
import { PlayerSearchOutcome } from "../../objects/PlayerSearch";

export class PlayerSearchRes extends FromServerPacket {
	public static readonly wireName = "PlayerSearchRes";

	public outcome!: PlayerSearchOutcome;
}
