import {
	AffectionBlockingFlag, BlockableAction
} from "../constants/AlterationBlockingConstants";
import {
	CookedRemedy, CookedRemedyAvailability
} from "../constants/AlterationConstants";

/**
 * Effects of an affection in the fights of the player, in attack and in defense (during its normal duration only), never
 * in friendly fights. The fragile flag and the healing multiplier of the affection also apply in its fights
 */
export type AffectionFightEffects = {

	// Fight alteration (id of FightConstants.FIGHT_ACTIONS.ALTERATION) the fighter starts the fight with, before the first turn
	startingAlteration?: string;

	// Multipliers of the stats of the fighter during the whole fight
	attackMultiplier?: number;
	defenseMultiplier?: number;
	speedMultiplier?: number;

	// The fight of a big event outcome is fled, and counts as a defeat. Where the fighter cannot flee (defense, island), its starting alteration applies
	fleesEventFights?: boolean;
};

/**
 * How an equipped weapon enchantment softens an affection, without ever removing it
 */
export type AffectionSoftening = {
	enchantmentId: string;

	// Multiplier of the spread health loss of the affection
	spreadHealthLossMultiplier?: number;

	// Healing multiplier replacing the one of the affection
	healingMultiplier?: number;

	/*
	 * The fighter does not start the fight with the starting alteration of the affection, when the weapon enchantment
	 * protects from it (EnchantmentUtils.getWeaponAlterationEnchantment). A fusion losing this protection does not declare it
	 */
	protectsFromStartingAlteration?: boolean;
};

/**
 * Reusable effects of an affection outside the fights. Every field is optional: an affection only declares what it does
 */
export type AffectionEffects = {

	// Health losses are multiplied by the fragile multiplier
	fragile?: boolean;

	// Every heal is multiplied by this value
	healingMultiplier?: number;

	// Heals never bring the health above this ratio of the max health
	maxHealthRatio?: number;

	// Ratio of the max health lost over the whole duration, spread over it, applied at each report and mini-event
	spreadHealthLossRatio?: number;

	// The next destination is drawn at random
	randomDestination?: boolean;

	// The labels of the choices of the events are masked, their emojis kept
	masksChoices?: boolean;

	// Chance that the possibility chosen in a big event is drawn at random
	randomBigEventChoiceChance?: number;

	// Fear: no ranked fight nor boat to the island, the boat of the island mini-event stays at the dock, only careful actions against a wild pet
	fearful?: boolean;

	// The way is lost: no boat to the island, the cart leaves for a destination the player does not see
	disoriented?: boolean;

	// Hunger: the first ration given to the pet during this hunger is eaten by the character
	hungry?: boolean;

	// A full stomach: no hunger falls on the character
	preventsHunger?: boolean;

	// Ratio of the max health recovered when the affection ends naturally (a digestion taken to its end)
	naturalEndHealthRatio?: number;

	// Sluggishness: the events read a speed of 0, the character outruns nothing. The fights keep their own effect
	sluggish?: boolean;

	// Heavy clothes: the speed the events read is multiplied by this value. The fights keep their own effect
	eventSpeedMultiplier?: number;

	// Clothes drying on the character: at its natural end, the affection may turn into a cold or a sickness, depending on the scenery
	catchesCold?: boolean;

	// Impaired judgement: the character signs nothing (class change, pet sale, guild creation, purchase at the notary)
	impairedJudgement?: boolean;

	fight?: AffectionFightEffects;

	softening?: AffectionSoftening;
};

/**
 * Part of a health change due to the affection of the player, so that the front can explain it
 * (e.g. 15 health lost of which 5 due to the affection, 20 healed instead of 40)
 */
export type HealthAffectionShare = {
	affectionId: string;

	// The change without the affection, excluding any overheal
	nominal: number;

	// The change once the affection applied, excluding any overheal
	affected: number;
};

/** Part of the reported HP loss attributable to an affection, already included in the total. */
export type ExtraDamage = {
	affectionId: string;
	amount: number;
};

/**
 * Why an affection refuses an action: the flag of its effects refusing it and the action, which together pick the
 * sentence told to the player
 */
export type AffectionRefusal = {
	flag: AffectionBlockingFlag;
	action: BlockableAction;
};

/**
 * Where the player can find a cooked remedy, with the potion of the remedy to show its name and emoji
 */
export type CookedRemedyLocation = {
	remedy: CookedRemedy;
	potionId: number;
	availability: CookedRemedyAvailability;

	// The cooking level teaching a recipe of the remedy, when the player does not know any and one is learned this way
	learnedAtCookingLevel?: number;
};
