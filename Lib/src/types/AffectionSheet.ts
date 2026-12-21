import {
	AffectionMinimumDurationTrigger, AlterationRemedy
} from "../constants/AlterationConstants";
import {
	RemedySource, ShownAffectionEffect
} from "../constants/AffectionSheetConstants";

/**
 * A remedy of an affection and where the player finds it
 */
export type RemedyAvailability = {
	remedy: AlterationRemedy;
	source: RemedySource;

	// When the remedy can be taken again (the cooldown of the beds and of the meals), epoch milliseconds
	availableAt?: number;

	// The cooking level teaching the recipe of the remedy, with the source REMEDY_SOURCES.RECIPE_AT_COOKING_LEVEL
	cookingLevel?: number;
	progression?: {
		requiredLevel: number;
		requiredMissions: number;
	};
};

/**
 * The sheet of an affection: what it does, until when, and how to cure it from where the player is. An affection always
 * tells how to cure it: the sheet is shown when it falls, in the report, the profile, the refusals and « Se soigner »
 */
export type AffectionSheet = {
	affectionId: string;

	// Earliest natural end of the affection, epoch milliseconds
	endTime: number;

	// Absent once the event or destination condition has already been met
	pendingTrigger?: AffectionMinimumDurationTrigger;

	// What the affection does outside the fights, inherited effects included
	effects: ShownAffectionEffect[];

	// The fusions whose effects the affection kept when it replaced them, the most recent first
	inheritedFrom?: string[];

	remedies: RemedyAvailability[];
};
