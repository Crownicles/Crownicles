import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../../CrowniclesPacket";
import { ActivityExit } from "../../../constants/AlterationConstants";
import { AffectionRefusal } from "../../../types/AlterationTypes";
import { AffectionSheet } from "../../../types/AffectionSheet";

/**
 * A command refused by a state, an activity or an affection of the player
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class RequirementEffectPacket extends CrowniclesPacket {
	currentEffectId!: string;

	remainingTime!: number;

	// Why the affection refuses the command, picking the sentence told
	affectionRefusal?: AffectionRefusal;

	// The sheet of the affection refusing the command: how to cure it
	affectionSheet?: AffectionSheet;

	// The ways out of the activity refusing the command the player can take right now, offered as buttons
	exits?: ActivityExit[];
}
