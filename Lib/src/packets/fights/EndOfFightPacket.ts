import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { PostFightPetReactionType } from "../../constants/PetConstants";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandFightEndOfFightPacket extends CrowniclesPacket {
	winner!: {
		keycloakId?: string;
		monsterId?: string;
		finalEnergy: number;
		maxEnergy: number;
	};

	looser!: {
		keycloakId?: string;
		monsterId?: string;
		finalEnergy: number;
		maxEnergy: number;

		/** The fight was lost by not choosing an action in time; absent otherwise */
		outOfTime?: true;
	};

	draw!: boolean;

	turns!: number;

	maxTurns!: number;

	petReaction?: {
		keycloakId: string;
		reactionType: PostFightPetReactionType;
		loveDelta: number;
		petId: number;
		petSex: string;
		petNickname?: string;
	};
}
