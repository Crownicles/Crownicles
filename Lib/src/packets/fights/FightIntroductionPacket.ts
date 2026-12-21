import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { OwnedPet } from "../../types/OwnedPet";
import { FighterAffectionEffects } from "../../types/FightAffection";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandFightIntroduceFightersPacket extends CrowniclesPacket {
	fightId!: string;

	fightInitiatorKeycloakId!: string;

	fightOpponentKeycloakId?: string;

	fightOpponentMonsterId?: string;

	fightInitiatorActions!: Array<[string, number]>;

	fightOpponentActions!: Array<[string, number]>;

	fightInitiatorPet?: OwnedPet;

	fightOpponentPet?: OwnedPet;

	// What the affection of each fighter does in the fight, absent when it does nothing
	fightInitiatorAffection?: FighterAffectionEffects;

	fightOpponentAffection?: FighterAffectionEffects;

	friendly?: boolean;

	// Level above which the fighters are capped (friendly fights)
	levelCap?: number;
}
