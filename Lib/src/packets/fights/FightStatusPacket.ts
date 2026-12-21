import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { FightAffectedStats } from "../../types/FightAffection";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandFightStatusPacket extends CrowniclesPacket {
	fightId!: string;

	numberOfTurn!: number;

	maxNumberOfTurn!: number;

	activeFighter!: {
		keycloakId?: string;
		monsterId?: string;
		glory?: number;
		stats: {
			power: number;
			attack: number;
			defense: number;
			speed: number;
			breath: number;
			maxBreath: number;
			breathRegen: number;
		};

		// Stats modified by the affection of the fighter during the whole fight
		affectedStats?: FightAffectedStats;
	};

	defendingFighter!: {
		keycloakId?: string;
		monsterId?: string;
		glory?: number;
		stats: {
			power: number;
			attack: number;
			defense: number;
			speed: number;
			breath: number;
			maxBreath: number;
			breathRegen: number;
		};

		// Stats modified by the affection of the fighter during the whole fight
		affectedStats?: FightAffectedStats;
	};
}
