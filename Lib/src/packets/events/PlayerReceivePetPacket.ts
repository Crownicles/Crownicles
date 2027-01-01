import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SexTypeShort } from "../../constants/StringConstants";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerReceivePetPacket extends CrowniclesPacket {
	noRoomInGuild!: boolean;

	giveInGuild!: boolean;

	giveInPlayerInv!: boolean;

	petTypeId!: number;

	petSex!: SexTypeShort;

	petRarity!: number;

	/** The pet was found during an aurora night and kept its colors */
	iridescent?: boolean;
}
