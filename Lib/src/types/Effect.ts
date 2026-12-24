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
	COOKED_REMEDIES,
	CookedRemedy
} from "../constants/AlterationConstants";
import {
	AffectionEffects, AffectionFightEffects, AffectionSoftening
} from "./AlterationTypes";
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

	// Affections only: the affection does the player good. Nothing cures it, and any harmful affection takes its place
	beneficial?: boolean;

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

	// Affections only: the affection is a fusion of two affections, another one falling on it never adds a third floor
	fusion?: boolean;

	// Fusions only: remedies curing one part of the fusion, which leaves the other part with the remaining time of the fusion
	partialCures?: Partial<Record<AlterationRemedy, Effect>>;

	// Affections only: the character falls asleep for this time when the affection starts, and keeps the given affection when woken up before the end
	fallsAsleep?: AffectionSleep;

	/*
	 * Affections only: the affection comes from a choice of the player (waking up, setting off). It never takes the place
	 * of the affection already there, which stays and is prolonged by half of it: a choice never cures
	 */
	yieldsToCurrentAffection?: boolean;
};

/**
 * Sleep an affection puts the character in (dead drunk)
 */
export type AffectionSleep = {
	minutes: number;

	// The affection the character keeps when woken up before the end of the sleep
	wokenEarlyAs: Effect;
};

const FIGHT_ALTERATIONS = FightConstants.FIGHT_ACTIONS.ALTERATION;

/**
 * The fight effects of a replaced fusion its result keeps: never its starting alteration, a fighter starts with the one
 * of its own affection only
 */
function inheritedFightEffects(inherited: AffectionFightEffects | undefined): AffectionFightEffects {
	const fight: AffectionFightEffects = { ...inherited };
	delete fight.startingAlteration;
	return fight;
}

/**
 * The effects of an affection completed by those of a fusion it replaced, when it does not have them already. The
 * softening belongs to the affection it softens and is never inherited
 */
function inheritEffects(own: AffectionEffects, inherited: AffectionEffects): AffectionEffects {
	const {
		softening: _softening, fight: inheritedFight, ...inheritedRest
	} = inherited;
	const fight = {
		...inheritedFightEffects(inheritedFight),
		...own.fight
	};
	return {
		...inheritedRest,
		...own,
		...Object.keys(fight).length > 0 ? { fight } : {}
	};
}

/**
 * The effects of an affection once the weapon of the opposite element softened them: a smaller spread health loss, a
 * better healing. The weapon never removes the affection
 */
function softenEffects(effects: AffectionEffects, softening: AffectionSoftening): AffectionEffects {
	const softened = { ...effects };
	if (softening.healingMultiplier !== undefined) {
		softened.healingMultiplier = softening.healingMultiplier;
	}
	if (softening.spreadHealthLossMultiplier !== undefined && effects.spreadHealthLossRatio !== undefined) {
		softened.spreadHealthLossRatio = effects.spreadHealthLossRatio * softening.spreadHealthLossMultiplier;
	}
	return softened;
}

/**
 * Durations of the fusions applied directly (test command): the fusion of their two parts at full duration, the
 * longest plus half of the other
 */
function fusionMinutes(longest: number, other: number): number {
	return Math.round(longest + other * AlterationConstants.SECOND_AFFECTION_EXTENSION_RATIO);
}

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
		exits: [ACTIVITY_EXITS.FORCED_WAKE, ACTIVITY_EXITS.GUILD_BONUS],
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
				spreadHealthLossMultiplier: AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING,
				protectsFromStartingAlteration: true
			}
		},
		remedies: [
			ALTERATION_REMEDIES.BED,
			ALTERATION_REMEDIES.MEAL,
			COOKED_REMEDIES.HOT_SOUP
		]
	});

	public static readonly FEET_HURT = new Effect("feetHurt", ":foot:", 110, {
		slot: ALTERATION_SLOTS.ACTIVITY,
		announcesEnd: false,
		family: ACTIVITY_FAMILIES.BUSY,
		exits: [
			ACTIVITY_EXITS.TOKENS,
			ACTIVITY_EXITS.TIME_POTION,
			ACTIVITY_EXITS.SET_OFF,
			ACTIVITY_EXITS.GUILD_BONUS
		]
	});

	public static readonly HURT = new Effect("hurt", ":head_bandage:", 300, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: { fragile: true },
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HEALING_BALM]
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

		// Two wounds, or a wound and a burn: it combines like a wound with the other affections
		fusion: true,

		// Not fragile: for its long duration, the heals capped at half the health are enough, so that it can be played through
		effects: {
			maxHealthRatio: AlterationConstants.INJURED_MAX_HEALTH_RATIO,
			fight: { startingAlteration: FightConstants.FIGHT_ACTIONS.ALTERATION.BLEEDING }
		},
		remedies: [ALTERATION_REMEDIES.BED],
		partialCures: { [COOKED_REMEDIES.HEALING_BALM]: Effect.HURT }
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
		remedies: [ALTERATION_REMEDIES.MEAL, COOKED_REMEDIES.HOT_SOUP]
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
				spreadHealthLossMultiplier: AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING,
				protectsFromStartingAlteration: true
			}
		},
		remedies: [COOKED_REMEDIES.HEALING_BALM]
	});

	public static readonly TIRED = new Effect("tired", ":yawning_face:", Effect.SLEEPING.timeMinutes * AlterationConstants.TIRED_SKIPPED_SLEEP_MULTIPLIER, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			fragile: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.SLOWED }
		},
		remedies: [ALTERATION_REMEDIES.BED],
		yieldsToCurrentAffection: true
	});

	public static readonly SLOW = new Effect("slow", ":snail:", Effect.FEET_HURT.timeMinutes, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			sluggish: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.SLOWED }
		},
		remedies: [ALTERATION_REMEDIES.BED],
		yieldsToCurrentAffection: true
	});

	public static readonly SOAKED = new Effect("soaked", ":droplet:", 45, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		effects: {
			eventSpeedMultiplier: AlterationConstants.SOAKED_EVENT_SPEED_MULTIPLIER,
			catchesCold: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.SOAKED }
		},
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HOT_SOUP]
	});

	public static readonly WELL_FED = new Effect("wellFed", ":poultry_leg:", 240, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		beneficial: true,
		effects: {
			preventsHunger: true,
			naturalEndHealthRatio: AlterationConstants.WELL_FED_HEALTH_RATIO
		}
	});

	public static readonly FAMISHED = new Effect("famished", ":bone:", fusionMinutes(Effect.STARVING.timeMinutes, Effect.STARVING.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.FAMISHED,
			hungry: true,
			fight: {
				startingAlteration: FIGHT_ALTERATIONS.WEAK,
				speedMultiplier: AlterationConstants.FAMISHED_SPEED_MULTIPLIER
			}
		},
		remedies: [ALTERATION_REMEDIES.MEAL, COOKED_REMEDIES.HOT_SOUP]
	});

	public static readonly HYPOTHERMIA = new Effect("hypothermia", ":ice_cube:", fusionMinutes(Effect.FREEZING.timeMinutes, Effect.FREEZING.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.HYPOTHERMIA,
			fight: { startingAlteration: FIGHT_ALTERATIONS.FROZEN },

			// The fire weapon halves the loss, but no longer keeps the frost away in the fights
			softening: {
				enchantmentId: ItemEnchantment.BURNED_DAMAGE_1.id,
				spreadHealthLossMultiplier: AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING
			}
		},
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HOT_SOUP]
	});

	public static readonly TERRIFIED = new Effect("terrified", ":fearful:", fusionMinutes(Effect.SCARED.timeMinutes, Effect.SCARED.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			fearful: true,
			randomDestination: true,
			disoriented: true,
			fight: {
				startingAlteration: FIGHT_ALTERATIONS.PARALYZED,
				fleesEventFights: true
			}
		},
		remedies: [ALTERATION_REMEDIES.CITY_ARRIVAL]
	});

	public static readonly DEAD_DRUNK = new Effect("deadDrunk", ":beer:", AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES + Effect.CONFOUNDED.timeMinutes, {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			randomBigEventChoiceChance: AlterationConstants.DRUNK_RANDOM_CHOICE_CHANCE,
			impairedJudgement: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.SLEEPING }
		},

		// The end of the sleep leaves the dizziness
		partialCures: { [ALTERATION_REMEDIES.SLEEP]: Effect.CONFOUNDED },
		fallsAsleep: {
			minutes: AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES,
			wokenEarlyAs: Effect.DRUNK
		}
	});

	public static readonly INFECTED_WOUND = new Effect("infectedWound", ":microbe:", fusionMinutes(Effect.SICK.timeMinutes, Effect.HURT.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			fragile: true,
			healingMultiplier: AlterationConstants.SICK_HEALING_MULTIPLIER,
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.INFECTED_WOUND,
			fight: { startingAlteration: FIGHT_ALTERATIONS.POISONED },
			softening: {
				enchantmentId: ItemEnchantment.POISONED_DAMAGE_1.id,
				protectsFromStartingAlteration: true
			}
		},
		remedies: [ALTERATION_REMEDIES.BED, COOKED_REMEDIES.HEALING_BALM],
		partialCures: { [COOKED_REMEDIES.HERBAL_TEA]: Effect.HURT }
	});

	public static readonly FEVERISH = new Effect("feverish", ":sneezing_face:", fusionMinutes(Effect.SICK.timeMinutes, Effect.FREEZING.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			healingMultiplier: AlterationConstants.SICK_HEALING_MULTIPLIER,
			masksChoices: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.CONFUSED },

			// The cold of a frost weapon brings the fever down, the delirium stays in the fights
			softening: {
				enchantmentId: ItemEnchantment.FROZEN_DAMAGE_1.id,
				healingMultiplier: AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER
			}
		},
		remedies: [ALTERATION_REMEDIES.BED],
		partialCures: {
			[COOKED_REMEDIES.HERBAL_TEA]: Effect.FREEZING,
			[ALTERATION_REMEDIES.MEAL]: Effect.SICK,
			[COOKED_REMEDIES.HOT_SOUP]: Effect.SICK
		}
	});

	public static readonly WEAKENED = new Effect("weakened", ":woozy_face:", fusionMinutes(Effect.SICK.timeMinutes, Effect.STARVING.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			healingMultiplier: AlterationConstants.SICK_HEALING_MULTIPLIER,
			spreadHealthLossRatio: AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.WEAKENED,
			hungry: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.WEAK }
		},
		partialCures: {
			[ALTERATION_REMEDIES.BED]: Effect.STARVING,
			[COOKED_REMEDIES.HERBAL_TEA]: Effect.STARVING,
			[ALTERATION_REMEDIES.MEAL]: Effect.SICK,
			[COOKED_REMEDIES.HOT_SOUP]: Effect.SICK
		}
	});

	public static readonly ASTRAY = new Effect("astray", ":fog:", fusionMinutes(Effect.LOST.timeMinutes, Effect.CONFOUNDED.timeMinutes), {
		slot: ALTERATION_SLOTS.AFFECTION,
		announcesEnd: true,
		fusion: true,
		effects: {
			randomDestination: true,
			disoriented: true,
			masksChoices: true,
			fight: { startingAlteration: FIGHT_ALTERATIONS.STUNNED }
		},
		partialCures: {
			[ALTERATION_REMEDIES.CITY_ARRIVAL]: Effect.CONFOUNDED,
			[ALTERATION_REMEDIES.BED]: Effect.LOST,
			[ALTERATION_REMEDIES.SLEEP]: Effect.LOST,
			[COOKED_REMEDIES.MOON_INFUSION]: Effect.LOST
		}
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

	/**
	 * What cures the affection besides its natural end: the remedies curing all of it, then those curing one part of a
	 * fusion only ({@link partialCureOf})
	 */
	get remedies(): readonly AlterationRemedy[] {
		return [...this.definition.remedies ?? [], ...Object.keys(this.definition.partialCures ?? {}) as AlterationRemedy[]];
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

	/**
	 * Whether the affection does the player good: nothing cures it, and any harmful affection takes its place
	 */
	get isBeneficial(): boolean {
		return this.definition.beneficial ?? false;
	}

	/**
	 * Whether the affection is a fusion of two affections: another affection falling on it never adds a third floor
	 */
	get isFusion(): boolean {
		return this.definition.fusion ?? false;
	}

	/**
	 * The sleep the affection puts the character in when it starts, if any
	 */
	get fallsAsleep(): AffectionSleep | undefined {
		return this.definition.fallsAsleep;
	}

	/**
	 * Whether the affection, coming from a choice of the player, leaves the affection already there in place and only
	 * prolongs it
	 */
	get yieldsToCurrentAffection(): boolean {
		return this.definition.yieldsToCurrentAffection ?? false;
	}

	/**
	 * What the affection does, completed by the effects of the fusions it replaced that it does not have itself
	 * @param inheritedFrom - The fusions the affection replaced, the most recent first: it wins when two of them do the same
	 */
	effectsWithInheritance(inheritedFrom: readonly Effect[]): AffectionEffects {
		return inheritedFrom.reduce((effects, fusion) => inheritEffects(effects, fusion.effects), this.effects);
	}

	/**
	 * The part of the fusion left when the remedy cures only the other one, null when the remedy cures all of it or nothing
	 */
	partialCureOf(remedy: AlterationRemedy): Effect | null {
		return this.definition.partialCures?.[remedy] ?? null;
	}

	canFinishWithSecondDose(remedy: CookedRemedy): boolean {
		const remaining = this.partialCureOf(remedy);
		return Boolean(remaining?.isCuredBy(remedy) && !remaining.partialCureOf(remedy));
	}

	/** Health potions ease wounds, burns and illness, including their part in a fusion. */
	canBeEasedByHealthPotion(): boolean {
		return this.isCuredBy(COOKED_REMEDIES.HEALING_BALM)
			|| this.isCuredBy(COOKED_REMEDIES.HERBAL_TEA);
	}

	/**
	 * How the equipped weapon softens the affection, null when its enchantment does not
	 * @param weaponEnchantmentId - The enchantment of the equipped weapon at the moment the effect applies
	 */
	softeningFor(weaponEnchantmentId: string | null): AffectionSoftening | null {
		const softening = this.effects.softening;
		if (!softening || !weaponEnchantmentId) {
			return null;
		}
		const weaponKind = ItemEnchantment.getById(weaponEnchantmentId)?.kind;
		return weaponKind === ItemEnchantment.getById(softening.enchantmentId)?.kind ? softening : null;
	}

	/**
	 * The given effects of the affection, softened by the equipped weapon when its enchantment softens the affection
	 * @param effects - What the affection does (with its inherited effects)
	 * @param weaponEnchantmentId - The enchantment of the equipped weapon at the moment the effect applies
	 */
	effectsSoftenedBy(effects: AffectionEffects, weaponEnchantmentId: string | null): AffectionEffects {
		const softening = this.softeningFor(weaponEnchantmentId);
		return softening ? softenEffects(effects, softening) : effects;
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
		return this.isAffection() && !this.isBeneficial && (this.remedies.includes(remedy) || AlterationConstants.REMEDIES_CURING_EVERY_AFFECTION.includes(remedy));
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
