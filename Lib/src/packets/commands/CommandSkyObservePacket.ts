import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	SkyEventView, SkyReward
} from "../../types/SkyEvent";
import { MoonPhaseId } from "../../constants/SkyConstants";
import { PetBasicInfo } from "../../types/PetBasicInfo";

/**
 * The player looks at the sky through their telescope
 */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandSkyObservePacketReq extends CrowniclesPacket {
}

/**
 * What an aurora did to the pet watching it with its master
 */
export type AuroraPetResult = {
	pet: PetBasicInfo;

	/** The pet kept the colors of the aurora */
	becameIridescent: boolean;

	/** The pet was on an expedition, and missed the only chance of that night */
	away?: boolean;
};

export type SkyObservationResult = {
	event: SkyEventView;

	reward: SkyReward;

	/** Reward of the steps of the sky notebook this observation completed */
	questReward?: SkyReward;

	auroraPet?: AuroraPetResult;
};

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandSkyObservePacketRes extends CrowniclesPacket {
	hasTelescope!: boolean;

	/** What the player saw, absent when nothing new is in the sky */
	observation?: SkyObservationResult;

	moonPhase!: MoonPhaseId;

	isNight!: boolean;

	/** Next rendezvous of the sky, told to a player who recently met the astronomer */
	nextRendezvous?: SkyEventView;
}
