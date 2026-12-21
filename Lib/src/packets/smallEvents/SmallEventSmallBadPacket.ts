import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SmallEventWithDamage } from "./SmallEventPacket";

export enum SmallEventBadIssue {
	HEALTH = "healthLost",
	MONEY = "moneyLost",
	TIME = "timeLost"
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventSmallBadPacket extends SmallEventWithDamage {
	amount!: number;

	issue!: SmallEventBadIssue;

	effectId?: string;
}
