import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { PlayerSearchPurpose } from "../../constants/PlayerSearchConstants";
import { FoundPlayer } from "../../types/FoundPlayer";

/** The front end knows the names, Core knows who plays: it is given the accounts whose name matched, best match first */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandPlayerSearchPacketReq extends CrowniclesPacket {
	keycloakIds!: string[];

	purpose!: PlayerSearchPurpose;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPlayerSearchPacketRes extends CrowniclesPacket {
	players!: FoundPlayer[];
}
