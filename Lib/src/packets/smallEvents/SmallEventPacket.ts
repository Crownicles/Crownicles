import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import type { KarmaTier } from "../../constants/KarmaConstants";
import type { ExtraDamage } from "../../types/AlterationTypes";
import type { Scenery } from "../../types/Biome";
import type { ShownGear } from "../../types/ShownGear";

@sendablePacket(PacketDirection.NONE)
export class SmallEventPacket extends CrowniclesPacket {
	/**
	 * Sceneries around the player when the small event started, for the texts that depend on the place. Filled once for
	 * every small event by the report, omitted outside the continent
	 */
	sceneries?: readonly Scenery[];

	/**
	 * Equipment of the player when the small event started, for the texts that tell it. Filled with the sceneries
	 */
	gear?: ShownGear;
}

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

	/**
	 * What people know of the player after the change, sent with it
	 */
	karmaTier?: KarmaTier;
}

@sendablePacket(PacketDirection.NONE)
export class SmallEventAddSomething extends SmallEventPacket {
	amount!: number;
}
