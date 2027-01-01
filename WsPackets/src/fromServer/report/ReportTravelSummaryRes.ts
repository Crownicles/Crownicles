import { FromServerPacket } from "../FromServerPacket";
import {
	AffectionSheet, HealthAlert, SetOffCost, WakeUpOffer
} from "../../objects/Affection";

export class ReportTravelSummaryRes extends FromServerPacket {
	public static readonly wireName = "ReportTravelSummaryRes";

	startMap!: {
		id: number;
		type: string;
	};

	endMap!: {
		id: number;
		type: string;
	};

	startTime!: number;

	arriveTime!: number;

	/** What the next stop counts from: the departure, the last small event or the end of an alteration. */
	lastStopTime!: number;

	nextStopTime!: number;

	isOnBoat!: boolean;

	effect?: string;

	effectDuration?: number;

	effectEndTime?: number;

	points!: {
		show: boolean;
		cumulated: number;
	};

	energy!: {
		show: boolean;
		current: number;
		max: number;
	};

	lastSmallEventId?: string;

	tokens?: {
		cost: number;
		canAfford: boolean;
	};

	/** The sheet of the affection of the player while it lasts. */
	affectionSheet?: AffectionSheet;

	/** The sleeping player can wake up now. */
	wakeUp?: WakeUpOffer;

	/** The player with sore feet can set off again now. */
	setOff?: SetOffCost;

	/** The boat leaving the island arrives sooner once its sail is reinforced. */
	sail?: {
		canReinforce: boolean;
	};

	isInCity!: boolean;

	healthAlert?: HealthAlert;

	/** Debt owed at the notary since a death, present while it is not repaid. */
	debt?: number;

	/** Money still missing to repay the debt, zero once it can be. */
	debtShortfall?: number;
}
