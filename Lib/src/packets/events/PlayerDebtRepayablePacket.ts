import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";

/** The credited player can now settle their entire debt at the notary. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerDebtRepayablePacket extends CrowniclesPacket {
	declare keycloakId: string;
}
