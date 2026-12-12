import {
	ACTIVITY_EXITS,
	ActivityExit,
	AFFECTION_MINIMUM_DURATION_TRIGGERS,
	AffectionMinimumDurationTrigger,
	ALTERATION_REMEDIES,
	ALTERATION_SLOTS,
	AlterationConstants,
	AlterationRemedy,
	AlterationSlot,
	COOKED_REMEDIES
} from "../constants/AlterationConstants";
import { AffectionEffects } from "./AlterationTypes";
import {
	ACTIVITY_FAMILIES, ActivityFamily, AffectionBlockingFlag, BlockableAction
} from "../constants/AlterationBlockingConstants";
import {
	familyRefuses, getRefusingFlag
} from "../utils/AlterationBlockingUtils";
import { FightConstants } from "../constants/FightConstants";
import { ItemEnchantment } from "./ItemEnchantment";

const effects = new Map<string, Effect>();

/**
 * Data of an alteration: its slot and what it does. Everything an alteration does is declared here
 */
type EffectDefinition = {
	slot: AlterationSlot;

	// Whether the end of the alteration is told to the player
	announcesEnd: boolean;

	// Affections only: what the affection does outside the fights
	effects?: AffectionEffects;

	// Affections only: what cures the affection besides its natural end
	remedies?: readonly AlterationRemedy[];

	// Activities only: what the character can still do during the activity (see ACTIVITY_FAMILY_BLOCKS)
	family?: ActivityFamily;

	// Activities only: how to leave the activity before its natural end
	exits?: readonly ActivityExit[];

	// Activities only: remedy applied to the affection when the activity ends naturally
	naturalEndRemedy?: AlterationRemedy;

	// Activities only: ratio of the max health recovered per hour spent in the activity, credited when it ends
	healthRatioPerHour?: number;
};

const STATE: EffectDefinition = {
	slot: ALTERATION_SLOTS.STATE,
	announcesEnd: false
};

export class Effect {
	public static readonly NOT_STARTED = new Effect("notStarted", ":baby:", 0, STATE);

	public static readonly DEAD = new Effect("dead", ":skull:", 16666667, STATE);

	public static readonly NO_EFFECT = new Effect("none", ":smiley:", 0, STATE);

	public static readonly SLEEPING = new Effect("sleeping", ":sleeping:", 180, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: true,
		family: ACTIVITY_FAMILIES.ASLEEP,
		exits: [ACTIVITY_EXITS.GUILD_BONUS],
		naturalEndRemedy: ALTERATION_REMEDIES.SLEEP,
		healthRatioPerHour: AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR
	});

	public static readonly DRUNK = new Effect("drunk", ":zany_face:", 240, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			randomBigEventChoiceChance: AlterationConstants.DRUNK_RANDOM_CHOICE_CHANCE,
			impairedJudgement: true,
			fight: {
				attackMultiplier: AlterationConstants.DRUNK_FIGHT_MULTIPLIERS.ATTACK,
				defenseMultiplier: AlterationConstants.DRUNK_FIGHT_MULTIPLIERS.DEFENSE
			}
		},
		remedies: [
			ALTERATION_REMEDIES.BED,
			ALTERATION_REMEDIES.SLEEP,
			COOKED_REMEDIES.MOON_INFUSION
		]
	});

	public static readonly FREEZING = new Effect("freezing", ":cold_face:", 60, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.FREEZING,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.FROZEN },
			softening: {
				enchantmentId: ItemEnchantment.BURNED_DAMAGE_1.id,
				protectsFromStartingAlteration: true
			}
		},
		remedies: [
			ALTERATION_REMEDIES.BED,
			ALTERATION_REMEDIES.MEAL,
			COOKED_REMEDIES.FIERY_BROTH
		]
	});

	public static readonly FEET_HURT = new Effect("feetHurt", ":foot:", 110, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: false,
		family: ACTIVITY_FAMILIES.BUSY,
		exits: [
			ACTIVITY_EXITS.TOKENS,
			ACTIVITY_EXITS.TIME_POTION,
			ACTIVITY_EXITS.GUILD_BONUS
		]
	});

	public static readonly HURT = new Effect("hurt", ":head_bandage:", 300, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: { fragile: true },
		remedies: [ALTERATION_REMEDIES.BED]
	});

	public static readonly SICK = new Effect("sick", ":sick:", 330, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: { healingMultiplier: AlterationConstants.SICK_HEALING_MULTIPLIER },
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HERBAL_TEA]
	});

	public static readonly JAILED = new Effect("jailed", ":lock:", 1440, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: true,
		family: ACTIVITY_FAMILIES.LOCKED_UP,
		exits: [ACTIVITY_EXITS.UNLOCK]
	});

	public static readonly INJURED = new Effect("injured", ":dizzy_face:", 660, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			fragile: true,
			maxHealthRatio: AlterationConstants.INJURED_MAX_HEALTH_RATIO,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.BLEEDING }
		},
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.CRYSTAL_OINTMENT]
	});

	public static readonly OCCUPIED = new Effect("occupied", ":clock2:", 0, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: false,
		family: ACTIVITY_FAMILIES.BUSY,
		exits: [
			ACTIVITY_EXITS.TOKENS,
			ACTIVITY_EXITS.TIME_POTION,
			ACTIVITY_EXITS.GUILD_BONUS
		]
	});

	public static readonly STARVING = new Effect("starving", ":drooling_face:", 50, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.STARVING,
			hungry: true,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.WEAK }
		},
		remedies: [ALTERATION_REMEDIES.MEAL, COOKED_REMEDIES.STEW]
	});

	public static readonly CONFOUNDED = new Effect("confounded", ":confounded:", 40, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			masksChoices: true,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.STUNNED }
		},
		remedies: [
			ALTERATION_REMEDIES.BED,
			ALTERATION_REMEDIES.SLEEP,
			COOKED_REMEDIES.MOON_INFUSION
		]
	});

	public static readonly SCARED = new Effect("scared", ":scream:", 15, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			fearful: true,
			fight: {
				startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.STUNNED,
				fleesEventFights: true
			}
		},
		remedies: [ALTERATION_REMEDIES.CITY_ARRIVAL]
	});

	public static readonly LOST = new Effect("lost", ":face_with_monocle:", 270, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			randomDestination: true,
			disoriented: true
		},
		remedies: [ALTERATION_REMEDIES.CITY_ARRIVAL]
	});

	public static readonly FISHED = new Effect("fished", ":fish:", 5, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: false,
		family: ACTIVITY_FAMILIES.BUSY,
		exits: [ACTIVITY_EXITS.TOKENS, ACTIVITY_EXITS.GUILD_BONUS]
	});

	public static readonly WORKING = new Effect("working", ":man_mechanic:", 75, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: false,
		family: ACTIVITY_FAMILIES.BUSY,
		exits: [
			ACTIVITY_EXITS.TOKENS,
			ACTIVITY_EXITS.TIME_POTION,
			ACTIVITY_EXITS.GUILD_BONUS
		]
	});

	public static readonly BURNING = new Effect("burning", ":hot_face:", 25, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.BURNED },
			softening: {
				enchantmentId: ItemEnchantment.FROZEN_DAMAGE_1.id,
				protectsFromStartingAlteration: true
			}
		},
		remedies: [COOKED_REMEDIES.POULTICE]
	});


	public static getById(id: string): Effect | null {
		return effects.get(id) ?? null;
	}

	public static getAll(): IterableIterator<Effect> {
		return effects.values();
	}

	/**
	 * Every alteration of the given slot
	 */
	public static getAllOfSlot(slot: AlterationSlot): Effect[] {
		return Array.from(effects.values()).filter(effect => effect.slot === slot);
	}

	/**
	 * Every affection the remedy cures
	 */
	public static getAffectionsCuredBy(remedy: AlterationRemedy): Effect[] {
		return Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).filter(affection => affection.isCuredBy(remedy));
	}


	private readonly _id: string;

	private readonly _v4Id: string;

	private readonly _timeMinutes: number;

	private readonly definition: EffectDefinition;

	private constructor(id: string, v4Id: string, timeMinutes: number, definition: EffectDefinition) {
		this._id = id;
		this._timeMinutes = timeMinutes;
		this._v4Id = v4Id;
		this.definition = definition;
		effects.set(id, this);
	}

	get timeMinutes(): number {
		return this._timeMinutes;
	}

	get id(): string {
		return this._id;
	}

	get v4Id(): string {
		return this._v4Id;
	}

	get slot(): AlterationSlot {
		return this.definition.slot;
	}

	get announcesEnd(): boolean {
		return this.definition.announcesEnd;
	}

	/**
	 * What the affection does outside the fights (nothing for the other alterations)
	 */
	get effects(): AffectionEffects {
		return this.definition.effects ?? {};
	}

	get remedies(): readonly AlterationRemedy[] {
		return this.definition.remedies ?? [];
	}

	get exits(): readonly ActivityExit[] {
		return this.definition.exits ?? [];
	}

	get naturalEndRemedy(): AlterationRemedy | undefined {
		return this.definition.naturalEndRemedy;
	}

	/**
	 * Ratio of the max health recovered per hour spent in the activity, 0 for an activity that gives no health back
	 */
	get healthRatioPerHour(): number {
		return this.definition.healthRatioPerHour ?? 0;
	}

	isActivity(): boolean {
		return this.slot === ALTERATION_SLOTS.ACTIVITY;
	}

	isAffection(): boolean {
		return this.slot === ALTERATION_SLOTS.AFFECTION;
	}

	/**
	 * Whether the remedy cures this affection
	 */
	isCuredBy(remedy: AlterationRemedy): boolean {
		return this.isAffection() && (this.remedies.includes(remedy) || AlterationConstants.REMEDIES_CURING_EVERY_AFFECTION.includes(remedy));
	}

	/**
	 * Whether the activity can be left this way before its natural end
	 */
	allowsExit(exit: ActivityExit): boolean {
		return this.exits.includes(exit);
	}

	/**
	 * Family of the activity: what the character can still do during it. Undefined for a state or an affection
	 */
	get family(): ActivityFamily | undefined {
		return this.definition.family;
	}

	/**
	 * The flag of the affection refusing the action, null when it lets the action through (and for any other alteration)
	 */
	getRefusingFlag(action: BlockableAction): AffectionBlockingFlag | null {
		return getRefusingFlag(this.effects, action);
	}

	/**
	 * Whether this alteration refuses the action: an activity by its family, an affection by the flags of its effects.
	 * The states (not started, dead) refuse what each command declares, not by action
	 */
	refuses(action: BlockableAction): boolean {
		return familyRefuses(this.family, action) || this.getRefusingFlag(action) !== null;
	}

	/**
	 * Until when the affection lasts at least, besides its duration: a random destination only plays at the choice of
	 * the destination, every other affection is lived at least during one event
	 */
	get minimumDurationTrigger(): AffectionMinimumDurationTrigger {
		return this.effects.randomDestination ? AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE : AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END;
	}
}
