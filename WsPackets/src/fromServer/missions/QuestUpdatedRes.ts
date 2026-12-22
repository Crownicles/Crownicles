import { FromServerPacket } from "../FromServerPacket";
import {
	QuestProgress, QuestUpdateKind
} from "../../objects/Quest";

/** Pushed when a quest is obtained, moves forward or is completed. */
export class QuestUpdatedRes extends FromServerPacket {
	public static readonly wireName = "QuestUpdatedRes";

	public quest!: QuestProgress;

	public update!: QuestUpdateKind;

	/** Categories of a collection quest completed by this update. */
	public completedCategories?: string[];
}
