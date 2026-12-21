import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import type { ExtraDamage } from "../../types/AlterationTypes";

@sendablePacket(PacketDirection.NONE)
export class SmallEventPacket extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class SmallEventWithDamage extends SmallEventPacket {
	extraDamage?: ExtraDamage;
}

@sendablePacket(PacketDirection.NONE)
export class SmallEventAddSomething extends SmallEventPacket {
	amount!: number;
}
