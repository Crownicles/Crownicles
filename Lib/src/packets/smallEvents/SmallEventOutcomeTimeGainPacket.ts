import { SmallEventAddSomething } from "./SmallEventPacket";
import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";

/**
 * Time a big event outcome gained on the trip it started (amount, in minutes), told by the text of that outcome
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventOutcomeTimeGainPacket extends SmallEventAddSomething {
	eventId!: number;

	possibilityId!: string;

	outcomeId!: string;
}
