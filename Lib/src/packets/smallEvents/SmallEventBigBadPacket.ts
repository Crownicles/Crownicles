import { SmallEventWithDamage } from "./SmallEventPacket";
import { SmallEventBigBadKind } from "../../types/SmallEventBigBadKind";
import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventBigBadPacket extends SmallEventWithDamage {
	kind!: SmallEventBigBadKind;

	lifeLost!: number;

	receivedStory!: string;

	moneyLost!: number;

	effectId?: string;
}
