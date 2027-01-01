import { FromServerPacket } from "../FromServerPacket";

export const REINFORCE_SAIL_OUTCOMES = {
	REINFORCED: "reinforced",
	REFUSED: "refused",

	/** The boat arrived or the materials are gone since the offer: nothing is spent. */
	UNAVAILABLE: "unavailable"
} as const;

export type ReinforceSailOutcome =
	| {
		type: typeof REINFORCE_SAIL_OUTCOMES.REINFORCED;

		/** Which damage was repaired: each has its own story. */
		damage: string;
	}
	| { type: typeof REINFORCE_SAIL_OUTCOMES.REFUSED }
	| { type: typeof REINFORCE_SAIL_OUTCOMES.UNAVAILABLE };

/** What came of the offer to reinforce the sail of the boat. */
export class ReportReinforceSailRes extends FromServerPacket {
	public static readonly wireName = "ReportReinforceSailRes";

	outcome!: ReinforceSailOutcome;
}
