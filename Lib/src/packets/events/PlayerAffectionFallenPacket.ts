import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { AffectionSheet } from "../../types/AffectionSheet";

/**
 * An affection fell on the player: its sheet tells what it does, until when and how to cure it
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerAffectionFallenPacket extends CrowniclesPacket {
	keycloakId!: string;

	sheet!: AffectionSheet;

	// Absent for a new affection, equal to the sheet id for a prolongation
	previousAffectionId?: string;

	canContinueTravel?: boolean;

	activity?: {
		id: string;
		endTime: number;
	};
}
