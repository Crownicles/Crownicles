import { FromServerPacket } from "../FromServerPacket";
import {
	ReactionCollectorData, ReactionCollectorReaction
} from "../collectors";
import { Scenery } from "../../objects/Scenery";

export class ReactionCollectorCreation extends FromServerPacket {
	public static readonly wireName = "ReactionCollectorCreation";

	id!: string;

	data!: ReactionCollectorData;

	/**
	 * Order is significant: a client answers a collector by the index of its choice in this array.
	 */
	reactions!: ReactionCollectorReaction[];

	endTime!: number;

	/** What surrounds the player when a small event asks the question, absent outside the continent. */
	sceneries?: Scenery[];
}
