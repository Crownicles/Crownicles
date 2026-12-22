import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SmallEventPacket } from "./SmallEventPacket";
import { KarmaTier } from "../../constants/KarmaConstants";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventReputationPacket extends SmallEventPacket {
	/**
	 * What people know of the player: their karma itself is never sent
	 */
	tier!: KarmaTier;
}
