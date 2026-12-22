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
export class SmallEventWithKarma extends SmallEventPacket {
	/**
	 * Karma won (positive) or lost (negative) by the choice of the player: the front only shows whether it improves or worsens
	 */
	karma?: number;
}

@sendablePacket(PacketDirection.NONE)
export class SmallEventAddSomething extends SmallEventPacket {
	amount!: number;
}
