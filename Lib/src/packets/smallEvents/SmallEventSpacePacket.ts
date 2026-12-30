import { SmallEventPacket } from "./SmallEventPacket";
import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	SkyAsteroid, SkyEventView, SkyReward
} from "../../types/SkyEvent";

/**
 * The player meets the astronomer on the road
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventSpacePacket extends SmallEventPacket {
	/** The astronomer just gave the telescope to the player */
	telescopeGiven!: boolean;

	/** A fireball which fell in the last hours */
	fireball?: SkyEventView;

	/** The asteroid passing closest today, absent when the sky is covered */
	dayObject?: SkyAsteroid;

	/** What the sky holds in the next hours */
	agenda!: SkyEventView[];

	/** Reward of the step of the sky notebook the meeting completed */
	questReward?: SkyReward;
}
