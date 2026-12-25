import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { OwnedPet } from "../../types/OwnedPet";
import { PetFood } from "../../types/PetFood";

export enum CommandPetFeedResult {
	HAPPY = "happy",
	VERY_HAPPY = "veryHappy",
	VERY_VERY_HAPPY = "veryVeryHappy",
	DISLIKE = "dislike"
}

/**
 * What happens when the hungry character eats the ration meant for their pet
 */
export enum CommandPetFeedRationEatenOutcome {

	// The meat or the salad makes the character sick
	SICK = "sick",

	// The ultimate soup cures the hunger
	HUNGER_CURED = "hungerCured",

	// The ultimate soup is eaten, the character would like more
	STILL_HUNGRY = "stillHungry",

	// The treat is spat out
	SPAT_OUT = "spatOut"
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandPetFeedPacketReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedNoPetErrorPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedPetOnExpeditionErrorPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedNotHungryErrorPacket extends CrowniclesPacket {
	pet!: OwnedPet;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedNoMoneyFeedErrorPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedGuildStorageEmptyErrorPacket extends CrowniclesPacket {}

/** The pet owned by the player changed while the feed menu was open */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedSituationChangedErrorPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedCancelErrorPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedSuccessPacket extends CrowniclesPacket {
	result!: CommandPetFeedResult;
}

/**
 * The hungry character ate the ration meant for their pet: the pet is not fed and the ration is consumed
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandPetFeedRationEatenPacket extends CrowniclesPacket {
	pet!: OwnedPet;

	food!: PetFood;

	outcome!: CommandPetFeedRationEatenOutcome;

	// The affection of the character once the ration made them sick
	affectionId?: string;
}
