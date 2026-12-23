import { FromServerPacket } from "../FromServerPacket";
import {
	MoonPhaseId, SkyEventView, SkyObservation
} from "../../objects/Sky";

export class SkyObserveRes extends FromServerPacket {
	public static readonly wireName = "SkyObserveRes";

	hasTelescope!: boolean;

	/** What the player saw, absent when nothing new is in the sky. */
	observation?: SkyObservation;

	moonPhase!: MoonPhaseId;

	isNight!: boolean;

	/** Next rendezvous of the sky, told to a player who recently met the astronomer. */
	nextRendezvous?: SkyEventView;
}
