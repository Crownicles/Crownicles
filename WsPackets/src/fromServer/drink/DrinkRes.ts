import { FromServerPacket } from "../FromServerPacket";
import { ItemNature } from "../../objects/ItemNature";
import { AffectionTrigger } from "../../objects/Affection";

/**
 * Effect of the potion the player drank. `value` is expressed in the unit of its nature.
 */
export class DrinkRes extends FromServerPacket {
	public static readonly wireName = "DrinkRes";

	value!: number;

	itemNature!: ItemNature;

	/** Number of doses drunk, for a remedy. */
	remedyDoses?: number;

	/** What the potion would have healed without the affection of the player. */
	healthAffectionShare?: {
		affectionId: string;
		nominal: number;
	};

	/** The time the potion took off the affection of the player. */
	relief?: {
		id: string;
		minutesSaved: number;
		ended?: boolean;
		endTime?: number;
		pendingTrigger?: AffectionTrigger;
	};
}

/** The chosen remedy cures nothing the player has: it was not drunk. */
export class DrinkUselessRemedy extends FromServerPacket {
	public static readonly wireName = "DrinkUselessRemedy";
}
