import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { OwnedPet } from "../../types/OwnedPet";
import {
	FightAffectionShare, FightAffectionStartingState
} from "../../types/FightAffection";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandFightHistoryItemPacket extends CrowniclesPacket {
	fightId!: string;

	fighterKeycloakId?: string;

	monsterId?: string;

	fightActionId!: string;

	usedFightActionId?: string; // Sometimes a fight action is used by another one

	customMessage?: boolean; // True if the fight action has an associated custom message instead of the default (only for attacks)

	customMessageFail?: boolean; // True if the failed fight action has an associated custom fail message instead of the default (only for attacks)

	status?: string; // See constants in FightAlterationResult or FightActionStatus for values

	pet?: OwnedPet;

	fightActionEffectDealt?: { // Stat change for the opponent in % (10 = 10%) can be negative
		newAlteration?: string;
		damages?: number;
		reflectedDamages?: number;
		defense?: number;
		attack?: number;
		speed?: number;
		breath?: number; // This one is not in %
		energy?: number; // Energy recovered by the opponent, not in %
		summoning?: number; // Number of allies summoned to attack
	};

	fightActionEffectReceived?: { // Stat change for the fighter in % (10 = 10%) can be negative
		newAlteration?: string;
		damages?: number;
		defense?: number;
		attack?: number;
		speed?: number;
		breath?: number; // This one is not in %
		energy?: number; // Energy recovered, not in %
	};

	// Part of the affections in the values above
	affectionShares?: {

		// The damages dealt, raised by the affection of the fighter taking them
		damages?: FightAffectionShare;

		// The energy recovered by the fighter, reduced by its affection
		energy?: FightAffectionShare;

		// The energy recovered by the opponent, reduced by its affection
		opponentEnergy?: FightAffectionShare;
	};

	// Before the first turn: the starting state the affection of the fighter gives, set or avoided. fightActionId is then its fight alteration
	affectionStartingState?: FightAffectionStartingState;
}
