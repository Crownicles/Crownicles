import { FromServerPacket } from "../FromServerPacket";
import {
	QuestProgress, QuestUpdateKind
} from "../../objects/Quest";

/** Pushed when a quest is obtained, moves forward or is completed. */
export class QuestUpdatedRes extends FromServerPacket {
	public static readonly wireName = "QuestUpdatedRes";

	/** False when the quest is somebody else's. */
	public self!: boolean;

	public quest!: QuestProgress;

	public update!: QuestUpdateKind;

	/** Categories of a collection quest completed by this update. */
	public completedCategories?: string[];
}
