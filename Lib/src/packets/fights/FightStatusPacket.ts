import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { FightFighterSnapshot } from "../../types/FightStatusSnapshot";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandFightStatusPacket extends CrowniclesPacket {
	fightId!: string;

	numberOfTurn!: number;

	maxNumberOfTurn!: number;

	activeFighter!: FightFighterSnapshot;

	defendingFighter!: FightFighterSnapshot;
}
