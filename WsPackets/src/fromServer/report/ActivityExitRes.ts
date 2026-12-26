import { FromServerPacket } from "../FromServerPacket";
import {
	AffectionNotice, ExtraDamage, HealthAffectionShare, SetOffCost, SetOffRefusal, TimedAffection
} from "../../objects/Affection";

export const ACTIVITY_EXIT_OUTCOMES = {
	WOKE_UP: "wokeUp",
	WAKE_UP_REFUSED: "wakeUpRefused",
	SET_OFF: "setOff",
	SET_OFF_REFUSED: "setOffRefused"
} as const;

export type ActivityExitOutcome =
	| {
		type: typeof ACTIVITY_EXIT_OUTCOMES.WOKE_UP;

		/** Health the sleep gave back before it was cut short. */
		healthRecovered?: number;
		healthAffectionShare?: HealthAffectionShare;
		affection: TimedAffection;
		affectionNotice?: AffectionNotice;
	}
	| { type: typeof ACTIVITY_EXIT_OUTCOMES.WAKE_UP_REFUSED }
	| {
		type: typeof ACTIVITY_EXIT_OUTCOMES.SET_OFF;
		healthLost: number;
		extraDamage?: ExtraDamage;
		affection: TimedAffection;
		affectionNotice?: AffectionNotice;
	}
	| {
		type: typeof ACTIVITY_EXIT_OUTCOMES.SET_OFF_REFUSED; reason: SetOffRefusal; cost?: SetOffCost;
	};

/** The player left their sleep or set off again on sore feet, before the natural end of the activity. */
export class ActivityExitRes extends FromServerPacket {
	public static readonly wireName = "ActivityExitRes";

	outcome!: ActivityExitOutcome;
}
