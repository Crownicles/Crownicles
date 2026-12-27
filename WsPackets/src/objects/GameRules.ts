import { OnboardingTrial } from "./Onboarding";
import { JourneyLevels } from "./Journey";
import { KingChallengeRules } from "./KingChallenge";
import { PlayerSearchPurpose } from "./PlayerSearch";
import {
	TextRule, TextRuleId
} from "./TextRules";

/** Inclusive bounds of a number the player types. */
export type NumberRange = {
	min: number;
	max: number;
};

/** An affection a cooked remedy cures, and what one dose leaves of it when it does not cure it all. */
export type CuredAffection = {
	affectionId: string;
	remainingAffectionId?: string;
};

export type AffectionRules = {

	/** The share of the maximum health, in percent, heals cannot exceed under the affections that cap it. */
	healthCapPercent: number;

	/** The health under which an affection that hurts little by little stops. */
	lingeringLossMinHealth: number;

	/** The minutes each point of a health potion takes off the affections it eases. */
	healthPotionMinutesPerPoint: number;

	/** What each cooked remedy cures, by remedy. */
	cookedRemedies: Record<string, CuredAffection[]>;
};

/** What the best level of each enchantment brings, in percent except for the breath, counted in points. */
export type EnchantmentRules = {
	attackPercent: number;

	/** Against players only, or monsters only. */
	targetedAttackPercent: number;
	damageTakenPercent: number;
	speedPercent: number;
	energyPercent: number;
	baseBreath: number;
	maxBreath: number;
	alterationDamagePercent: number;
	alterationResistancePercent: number;
};

/**
 * The game values the app needs before asking anything, read from Core's constants and sent with
 * the assets bundle: a balance change reaches installed apps without a store release.
 */
export type GameRules = {
	textRules: Record<TextRuleId, TextRule>;
	guild: {
		creationPrice: number;
		maxMembers: number;

		/** The minimum scores a chief can pick from, in increasing order. */
		recruitmentMinScoreSteps: number[];
	};
	journeyLevels: JourneyLevels;
	fight: {

		/** The share of the maximum energy a fighter needs to start a fight. */
		minimalEnergyRatio: number;

		/** How fast energy comes back; missing from the bundles of older servers. */
		energyRegeneration?: {
			minutes: number; amount: number;
		};
	};

	/** An attack played without the breath it costs. */
	breathlessAttack: {

		/** How often it fails, in percent. */
		failurePercent: number;
	};
	pet: {
		sellPrice: NumberRange;

		/** The love points from which a pet is tamed: a care only cheers up those below. */
		tamedLoveThreshold: number;
	};

	/** Looking for a player by name; missing on a server that cannot, where a player is still chosen by their rank. */
	playerSearch?: {
		minLength: number;

		/** What a player can be looked for; missing on a server of before the search of profiles. */
		purposes?: PlayerSearchPurpose[];
	};

	/** Fighters above this level are fought at it in a friendly fight. */
	friendlyFight: {
		levelCap: number;
	};

	/** How long, in hours, before each city service can be used again. */
	cooldownHours: {
		innMeal: number;
		innRoom: number;
		gardenWatering: number;

		/** Missing from the bundles of older servers: the app then says nothing of it before the choice. */
		classChange?: number;
	};

	/** What an apartment yields: a rent where the home stands, a capped bed elsewhere. */
	apartment: {
		dailyRent: number;
		minRentToClaim: number;
		bedLevelCap: number;
	};

	/** The royal contest trials, in campaign order. */
	onboardingTrials: OnboardingTrial[];

	kingChallenge: KingChallengeRules;

	affections: AffectionRules;

	enchantments: EnchantmentRules;

	/** The level only the royal blacksmith can bring an item to. */
	royalBlacksmithItemLevel: number;

	/** How many materials reinforcing the sail of the boat takes. */
	sailMaterialQuantity: number;

	respawn: {

		/** How many big events back the dearest equipment worn counts in the repair bill of a death. */
		repairBillMemoryBigEvents: number;
	};
};
