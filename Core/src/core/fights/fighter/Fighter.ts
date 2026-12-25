import { isWeakeningAlteration } from "../actions/WeakeningAlterations";
import { FighterStatus } from "../FighterStatus";
import { FightView } from "../FightView";
import { RandomUtils } from "../../../../../Lib/src/utils/RandomUtils";
import { PVEConstants } from "../../../../../Lib/src/constants/PVEConstants";
import { FightStatModifierOperation } from "../../../../../Lib/src/types/FightStatModifierOperation";
import {
	FightAlteration, FightAlterationDataController
} from "../../../data/FightAlteration";
import { FightAction } from "../../../data/FightAction";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";
import { FightActionType } from "../../../../../Lib/src/types/FightActionType";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FightBackgroundEffect, FightBackgroundEffectId, FighterAffectionEffects
} from "../../../../../Lib/src/types/FightAffection";
import { getFightBackgroundMultiplier } from "../../../../../Lib/src/utils/FightAffectionUtils";

type FighterStats = {
	energy: number | null;
	maxEnergy: number | null;
	speed: number | null;
	defense: number | null;
	attack: number | null;
	breath: number | null;
	maxBreath: number | null;
	breathRegen: number | null;
};

export type FightStatModifier = {
	origin: FightAction | null;
	operation: FightStatModifierOperation;
	value: number;
};

type FightDamageMultiplier = {
	value: number;
	turns: number;

	// When set, the multiplier only applies to the actions of this type
	actionType?: FightActionType;
};

type FightBreathRegenModifier = {
	value: number;
	turns: number;
};

type FightTypeResistance = {
	type: FightActionType;
	value: number;
	turns: number;
	reflectDamage?: boolean;
};

export abstract class Fighter {
	public nextFightAction: FightAction | null;

	public fightActionsHistory: (FightAction | FightAlteration)[];

	public availableFightActions: Map<string, FightAction>;

	public alterationTurn: number;

	public readonly level: number;

	public alteration: FightAlteration | null;

	protected stats: FighterStats;

	protected status: FighterStatus;

	private attackModifiers: FightStatModifier[];

	private defenseModifiers: FightStatModifier[];

	private speedModifiers: FightStatModifier[];

	private resistances: FightTypeResistance[];

	private damageMultipliers: FightDamageMultiplier[];

	private alterationsMultipliers: Map<string, number>;

	private alterationResistanceMultipliers: Map<string, number>;

	private breathRegenModifiers: FightBreathRegenModifier[];

	/**
	 * Multiplier applied to the effective damage this fighter deals, granted by its weapon attack enchantments.
	 * Defaults to 1 (no enchantment); set once at fight start for player fighters.
	 */
	private enchantmentDamageDealtMultiplier = 1;

	/**
	 * Multiplier applied to the effective damage this fighter receives, granted by its armor defense enchantment.
	 * A value below 1 reduces incoming damage. Defaults to 1 (no enchantment); set once at fight start for player fighters.
	 */
	private enchantmentDamageTakenMultiplier = 1;

	/**
	 * What the affection of the fighter does in this fight, null without affection (monsters, friendly fights)
	 */
	private affection: FighterAffectionEffects | null = null;

	/**
	 * Whether the current alteration is the starting state of the affection: an alteration inflicted by the opponent replaces it
	 */
	private alterationFromAffection = false;

	private overconfident = false;

	protected constructor(level: number, availableFightActions: FightAction[]) {
		this.stats = {
			energy: null,
			maxEnergy: null,
			speed: null,
			defense: null,
			attack: null,
			breath: null,
			maxBreath: null,
			breathRegen: null
		};
		this.attackModifiers = [];
		this.defenseModifiers = [];
		this.speedModifiers = [];
		this.nextFightAction = null;
		this.fightActionsHistory = [];
		this.status = FighterStatus.NOT_STARTED_PLAYER;
		this.alteration = null;
		this.alterationTurn = 0;
		this.level = level;
		this.damageMultipliers = [];
		this.alterationsMultipliers = new Map();
		this.alterationResistanceMultipliers = new Map();
		this.breathRegenModifiers = [];
		this.resistances = [];

		this.availableFightActions = new Map();
		for (const fightAction of availableFightActions) {
			this.availableFightActions.set(fightAction.id, fightAction);
		}
	}

	/**
	 * Make the fighter choose his next action
	 * @param fightView
	 * @param response
	 */
	abstract chooseAction(fightView: FightView, response: CrowniclesPacket[]): Promise<void>;

	/**
	 * Function called when the fight starts
	 * @param fightView
	 * @param startStatus
	 * @param response
	 */
	abstract startFight(fightView: FightView, startStatus: FighterStatus, response: CrowniclesPacket[]): Promise<void>;

	/**
	 * Function called when the fight ends
	 * @param winner Indicate if the fighter is the winner
	 * @param response
	 * @param bug - Indicate if the fighter is buggy
	 * @param turnCount
	 */
	abstract endFight(winner: boolean, response: CrowniclesPacket[], bug: boolean, turnCount: number): Promise<void>;

	/**
	 * Allow the fighter to unblock himself
	 */
	abstract unblock(): void;

	/**
	 * Set the status of the fighter
	 * @param newStatus
	 */
	setStatus(newStatus: FighterStatus): void {
		this.status = newStatus;
	}

	/**
	 * Get fighter attack
	 */
	public getAttack(): number {
		return this.calculateModifiedStat(this.stats.attack!, this.attackModifiers);
	}

	/**
	 * Get fighter defense
	 */
	public getDefense(): number {
		return this.calculateModifiedStat(this.stats.defense!, this.defenseModifiers);
	}

	/**
	 * Get fighter speed
	 */
	public getSpeed(): number {
		return this.calculateModifiedStat(this.stats.speed!, this.speedModifiers);
	}

	/**
	 * Get energy
	 */
	public getEnergy(): number {
		return this.stats.energy!;
	}

	/**
	 * Get the maximum energy
	 */
	public getMaxEnergy(): number {
		return this.stats.maxEnergy!;
	}

	/**
	 * Get the breath of the fighter
	 */
	public getBreath(): number {
		return this.stats.breath!;
	}

	/**
	 * Get the maximum breath of the fighter
	 */
	public getMaxBreath(): number {
		return this.stats.maxBreath!;
	}

	/**
	 * Get the regeneration amount breath of the fighter per turn
	 */
	public getRegenBreath(): number {
		let regen = this.stats.breathRegen!;
		for (const modifier of this.breathRegenModifiers) {
			regen += modifier.value;
		}
		return Math.max(0, regen);
	}

	public applyBreathRegenModifier(value: number, turns: number): void {
		this.breathRegenModifiers.push({
			value, turns
		});
	}

	/**
	 * Add (or remove if negative) breath to the fighter
	 * @param value The new breath
	 */
	public addBreath(value: number): number {
		this.stats.breath! += value;
		if (this.stats.breath! < 0) {
			this.stats.breath = 0;
		}
		else if (this.stats.breath! > this.stats.maxBreath!) {
			this.stats.breath = this.stats.maxBreath;
		}
		return this.stats.breath!;
	}

	/**
	 *Set the breath of the fighter
	 * @param value The new breath
	 */
	public setBreath(value: number): void {
		this.stats.breath = value;
	}

	/**
	 * Set the base energy of the fighter
	 * @param value
	 */
	public setBaseEnergy(value: number): void {
		this.stats.energy = value;
	}

	/**
	 * Apply an attack modifier
	 * @param modifier
	 */
	public applyAttackModifier(modifier: FightStatModifier): void {
		this.attackModifiers.push(modifier);
	}

	/**
	 * Apply a defense modifier
	 * @param modifier
	 */
	public applyDefenseModifier(modifier: FightStatModifier): void {
		this.defenseModifiers.push(modifier);
	}

	/**
	 * Apply a speed modifier
	 * @param modifier
	 */
	public applySpeedModifier(modifier: FightStatModifier): void {
		this.speedModifiers.push(modifier);
	}

	public applyResistance(resistance: FightTypeResistance): void {
		this.resistances.push(resistance);
	}

	/**
	 * Remove all attack modifiers for an origin
	 * @param origin
	 */
	public removeAttackModifiers(origin: FightAction): void {
		this.attackModifiers = this.attackModifiers.filter(modifier => modifier.origin !== origin);
	}

	/**
	 * Remove all defense modifiers for an origin
	 * @param origin
	 */
	public removeDefenseModifiers(origin: FightAction): void {
		this.defenseModifiers = this.defenseModifiers.filter(modifier => modifier.origin !== origin);
	}

	/**
	 * Remove all speed modifiers for an origin
	 * @param origin
	 */
	public removeSpeedModifiers(origin: FightAction): void {
		this.speedModifiers = this.speedModifiers.filter(modifier => modifier.origin !== origin);
	}

	/**
	 * Check if the fighter has an attack modifier with an origin
	 * @param origin
	 */
	public hasAttackModifier(origin: FightAction): boolean {
		return this.attackModifiers.filter(modifier => modifier.origin === origin).length !== 0;
	}

	/**
	 * Check if the fighter has a defense modifier with an origin
	 * @param origin
	 */
	public hasDefenseModifier(origin: FightAction): boolean {
		return this.defenseModifiers.filter(modifier => modifier.origin === origin).length !== 0;
	}

	/**
	 * Check if the fighter has a speed modifier with an origin
	 * @param origin
	 */
	public hasSpeedModifier(origin: FightAction): boolean {
		return this.speedModifiers.filter(modifier => modifier.origin === origin).length !== 0;
	}

	/**
	 * Apply a multiplier which multiply the total damages of the fighter
	 * @param multiplier
	 * @param turns The number of turns it lasts
	 * @param actionType When set, only the damages of the actions of this type are multiplied
	 */
	public applyDamageMultiplier(multiplier: number, turns: number, actionType?: FightActionType): void {
		this.damageMultipliers.push({
			value: multiplier,
			turns,
			...actionType && { actionType }
		});
	}

	/**
	 * Get the damage multiplier applying to all the actions of the fighter
	 */
	public getDamageMultiplier(): number {
		return this.multiplyDamageMultipliers(damageMultiplier => damageMultiplier.actionType === undefined);
	}

	/**
	 * Get the damage multiplier applying only to the actions of the given type
	 * @param actionType
	 */
	public getActionTypeDamageMultiplier(actionType: FightActionType): number {
		return this.multiplyDamageMultipliers(damageMultiplier => damageMultiplier.actionType === actionType);
	}

	private multiplyDamageMultipliers(isApplying: (damageMultiplier: FightDamageMultiplier) => boolean): number {
		return this.damageMultipliers
			.filter(isApplying)
			.reduce((multiplier, damageMultiplier) => multiplier * damageMultiplier.value, 1);
	}

	/**
	 * Set the multiplier applied to the effective damage this fighter deals (weapon attack enchantments)
	 * @param multiplier
	 */
	public setEnchantmentDamageDealtMultiplier(multiplier: number): void {
		this.enchantmentDamageDealtMultiplier = multiplier;
	}

	/**
	 * Get the multiplier applied to the effective damage this fighter deals (weapon attack enchantments)
	 */
	public getEnchantmentDamageDealtMultiplier(): number {
		return this.enchantmentDamageDealtMultiplier;
	}

	/**
	 * Set the multiplier applied to the effective damage this fighter receives (armor defense enchantment)
	 * @param multiplier
	 */
	public setEnchantmentDamageTakenMultiplier(multiplier: number): void {
		this.enchantmentDamageTakenMultiplier = multiplier;
	}

	/**
	 * Get the multiplier applied to the effective damage this fighter receives (armor defense enchantment)
	 */
	public getEnchantmentDamageTakenMultiplier(): number {
		return this.enchantmentDamageTakenMultiplier;
	}

	/**
	 * Give the fighter the affection counting in this fight: its background effects on the stats apply at once for the
	 * whole fight, its starting state before the first turn
	 * @param affection
	 */
	public setAffection(affection: FighterAffectionEffects): void {
		this.affection = affection;
		for (const backgroundEffect of affection.backgroundEffects) {
			this.applyBackgroundStatModifier(backgroundEffect);
		}
	}

	/**
	 * What the affection of the fighter does in this fight, null without affection
	 */
	public getAffection(): FighterAffectionEffects | null {
		return this.affection;
	}

	/**
	 * The multiplier a background effect of the affection applies to a value of the fighter (damages taken, heals), 1 without it
	 * @param effect
	 */
	public getAffectionMultiplier(effect: FightBackgroundEffectId): number {
		return getFightBackgroundMultiplier(this.affection, effect);
	}

	/**
	 * Start the fight with the starting state of the affection, by the same path as an inflicted alteration. It is marked as
	 * coming from the affection: an alteration the opponent inflicts replaces it, one the fighter gives itself fails as during
	 * any alteration
	 * @returns Whether the fighter starts the fight with it
	 */
	public applyAffectionStartingState(): boolean {
		const startingState = this.affection?.startingState;
		const alteration = startingState?.outcome === FIGHT_STARTING_STATE_OUTCOMES.SET
			? FightAlterationDataController.instance.getById(startingState.alterationId)
			: null;
		if (!alteration) {
			return false;
		}
		this.alterationFromAffection = this.newAlteration(alteration) === alteration;
		return this.alterationFromAffection;
	}

	private applyBackgroundStatModifier(backgroundEffect: FightBackgroundEffect): void {
		const modifier: FightStatModifier = {
			origin: null,
			operation: FightStatModifierOperation.MULTIPLIER,
			value: backgroundEffect.multiplier
		};
		const statModifiers: Partial<Record<FightBackgroundEffectId, () => void>> = {
			[FIGHT_BACKGROUND_EFFECTS.ATTACK]: () => this.applyAttackModifier(modifier),
			[FIGHT_BACKGROUND_EFFECTS.DEFENSE]: () => this.applyDefenseModifier(modifier),
			[FIGHT_BACKGROUND_EFFECTS.SPEED]: () => this.applySpeedModifier(modifier)
		};
		statModifiers[backgroundEffect.effect]?.();
	}

	public getResistanceMultiplier(type: FightActionType): number {
		let multiplier = 1;
		for (const resistance of this.resistances) {
			if (resistance.type === type) {
				multiplier *= 1 - resistance.value;
			}
		}
		return multiplier;
	}

	public getReflectedDamage(type: FightActionType, originalDamage: number): number {
		let reflectedDamage = 0;
		for (const resistance of this.resistances) {
			if (resistance.type === type && resistance.reflectDamage) {
				reflectedDamage += Math.round(originalDamage * resistance.value);
			}
		}
		return reflectedDamage;
	}


	/**
	 * Damage the fighter
	 * @param value
	 * @returns The new value of energy
	 */
	public damage(value: number): number {
		// Return current energy if no damage value
		if (!value) {
			return this.stats.energy!;
		}

		// Apply damage
		this.stats.energy = Math.max(0, this.stats.energy! - value);

		return this.stats.energy!;
	}

	/**
	 * Heal the fighter
	 * @param value
	 * @returns The new value of energy
	 */
	public heal(value: number): number {
		this.stats.energy! += value;
		const max = this.getMaxEnergy();
		if (this.stats.energy! > max) {
			this.stats.energy = max;
		}
		return this.stats.energy!;
	}

	/**
	 * Check if the player is dead
	 */
	public isDead(): boolean {
		return this.getEnergy() <= 0;
	}

	/**
	 * Check if the player is dead or buggy
	 */
	public isDeadOrBug(): boolean {
		return this.isDead() || this.status === FighterStatus.BUG;
	}

	/**
	 * The name of the function is very clear
	 */
	public kill(): void {
		this.stats.energy = 0;
	}

	/**
	 * Get a map of the fight actions executed and the amount of time it has been done
	 */
	public getFightActionCount(): Map<string, number> {
		const playerFightActionsHistory = new Map<string, number>();
		this.fightActionsHistory.forEach(action => {
			if (playerFightActionsHistory.has(action.id)) {
				playerFightActionsHistory.set(action.id, playerFightActionsHistory.get(action.id)! + 1);
			}
			else {
				playerFightActionsHistory.set(action.id, 1);
			}
		});
		return playerFightActionsHistory;
	}

	/**
	 * Whether the fighter thinks it has already won, and does not aim at the weaknesses of its opponent anymore
	 */
	isOverconfident(): boolean {
		return this.overconfident;
	}

	/**
	 * Make the fighter think it has already won, for the rest of the fight
	 */
	becomeOverconfident(): void {
		this.overconfident = true;
	}

	/**
	 * End the alteration weakening the fighter, with its effects. The ones the fighter gave itself to fight better stay
	 */
	recoverFromWeakness(): void {
		if (this.alteration && isWeakeningAlteration(this.alteration)) {
			this.removeAttackModifiers(this.alteration);
			this.removeDefenseModifiers(this.alteration);
			this.removeSpeedModifiers(this.alteration);
			this.removeAlteration();
		}
	}

	/**
	 * Action the fighter plays at the start of the turn of its opponent, before the alteration of this one takes effect.
	 * It is not one of its actions of the fight: it does not break a chain of two of them
	 */
	getReactionTo(_opponent: Fighter): FightAction | null {
		return null;
	}

	/**
	 * Check if the fighter has a fight alteration
	 */
	hasFightAlteration(): boolean {
		return this.alteration !== null;
	}

	/**
	 * Set a new fight alteration to the fighter. A fighter keeps the alteration it has, except the starting state of its
	 * affection, which an alteration inflicted by the opponent replaces
	 * @param alteration - the new fight alteration
	 * @param inflictedByOpponent - whether the opponent inflicts it, rather than the fighter giving it to itself
	 * returns the FighterAlterationId of the fight alteration that was set or kept
	 */
	newAlteration(alteration: FightAlteration, inflictedByOpponent = false): FightAlteration {
		if (inflictedByOpponent && this.alterationFromAffection) {
			this.removeAlteration();
		}
		if (this.alteration === null || this.alteration === alteration) {
			this.alterationTurn = 0;
		}
		if (this.alteration === null || alteration === null) {
			// Check for alteration conflict
			this.alteration = alteration;
		}
		return this.alteration;
	}

	/**
	 * Remove the player alteration
	 */
	removeAlteration(): void {
		// An opponent or a pet can end the starting state before its last turn cleans up its modifiers.
		if (this.alterationFromAffection && this.alteration) {
			this.removeAttackModifiers(this.alteration);
			this.removeDefenseModifiers(this.alteration);
			this.removeSpeedModifiers(this.alteration);
		}
		this.alterationTurn = 0;
		this.alteration = null;
		this.alterationFromAffection = false;
	}

	/**
	 * Weight of an action in the random choice of this fighter: 0 for all of them draws uniformly. It belongs to the
	 * fighter, as the instances of the actions are shared between the fights
	 */
	protected getSelectionWeight(_action: FightAction): number {
		return 0;
	}

	/**
	 * Get a random fight action id from the list of available fight actions for a fighter
	 */
	getRandomAvailableFightAction(): FightAction {
		const attacks = Array.from(this.availableFightActions.values());
		let availableAttacks = attacks.filter(action => action.breath <= this.getBreath()
			|| RandomUtils.crowniclesRandom.realZeroToOneInclusive() < PVEConstants.OUT_OF_BREATH_CHOOSE_PROBABILITY);

		availableAttacks = availableAttacks.length === 0 ? attacks : availableAttacks;

		const totalWeight = availableAttacks.reduce((sum, attack) => sum + this.getSelectionWeight(attack), 0);

		// Without any weight, use uniform random selection
		if (totalWeight === 0) {
			const randomIndex = RandomUtils.crowniclesRandom.integer(0, availableAttacks.length - 1);
			return availableAttacks[randomIndex];
		}

		// Use weighted random selection when weights are properly set
		let selectedAttack = availableAttacks[0]; // Default value
		let random = RandomUtils.crowniclesRandom.realZeroToOneInclusive() * totalWeight;

		for (const attack of availableAttacks) {
			random -= this.getSelectionWeight(attack);
			if (random <= 0) {
				selectedAttack = attack;
				break;
			}
		}
		return selectedAttack;
	}

	/**
	 * Get the last fight action used by a fighter (excluding alteration)
	 */
	getLastFightActionUsed(): FightAction | null {
		if (this.fightActionsHistory.length === 0) {
			return null;
		}
		const lastAction = this.fightActionsHistory[this.fightActionsHistory.length - 1];

		// If the last action is a FightAlteration and is the OutOfBreath alteration, return null
		if (lastAction instanceof FightAlteration && lastAction.id === FightConstants.FIGHT_ACTIONS.ALTERATION.OUT_OF_BREATH) {
			return null;
		}

		// If the last action is a FightAlteration (but not OutOfBreath), return the previous action
		return lastAction instanceof FightAlteration ? this.fightActionsHistory[this.fightActionsHistory.length - 2] : lastAction;
	}

	/**
	 * Remove the breathCost of a fight action from the fighter if possible. Returns true if the breath cost has been removed
	 * @param breathCost
	 */
	useBreath(breathCost: number): boolean {
		if (this.stats.breath! >= breathCost) {
			this.stats.breath! -= breathCost;
			return true;
		}
		return false;
	}

	/**
	 * Add the breathRegen of the fighter to its breath
	 * @param half - if true, the breath regeneration is divided by 2
	 */
	regenerateBreath(half: boolean): void {
		this.stats.breath! += half ? Math.ceil(this.stats.breathRegen! / 2) : this.stats.breathRegen!;
		if (this.stats.breath! > this.stats.maxBreath!) {
			this.stats.breath = this.stats.maxBreath;
		}
	}

	/**
	 * Lowers the current counters by one turn
	 */
	reduceCounters(): void {
		this.damageMultipliers = this.damageMultipliers.filter(damageMultiplier => {
			damageMultiplier.turns--;
			return damageMultiplier.turns >= 0;
		});

		this.resistances = this.resistances.filter(resistance => {
			resistance.turns--;
			return resistance.turns > 0;
		});

		this.breathRegenModifiers = this.breathRegenModifiers.filter(modifier => {
			modifier.turns--;
			return modifier.turns > 0;
		});
	}

	/**
	 * Get the base stats
	 */
	public getBaseStats(): FighterStats {
		return this.stats;
	}

	private calculateModifiedStat(base: number, modifiers: FightStatModifier[]): number {
		let value = base;
		for (const modifier of modifiers) {
			switch (modifier.operation) {
				case FightStatModifierOperation.ADDITION:
					value += modifier.value;
					break;
				case FightStatModifierOperation.MULTIPLIER:
					value *= modifier.value;
					break;
				case FightStatModifierOperation.SET_VALUE:
					value = modifier.value;
					return Math.round(value);
				default:
					break;
			}
		}

		return Math.round(value);
	}

	/**
	 * Set the alteration multiplier for an alteration id. The multiplier is applied on the opponents damage
	 * @param alterationId
	 * @param multiplier
	 */
	protected setAlterationMultiplier(alterationId: string, multiplier: number): void {
		this.alterationsMultipliers.set(alterationId, multiplier);
	}

	/**
	 * Get the alteration multiplier for an alteration id. If no multiplier is set, return 1. The multiplier is applied on the opponents damage
	 * @param alterationId
	 */
	public getAlterationMultiplier(alterationId: string): number {
		return this.alterationsMultipliers.get(alterationId) ?? 1;
	}

	/**
	 * Set the resistance multiplier applied to the damage of an alteration this fighter suffers.
	 * Granted by a weapon damage enchantment protecting against the opposite element. Below 1 reduces the damage taken.
	 * @param alterationId
	 * @param multiplier
	 */
	protected setAlterationResistanceMultiplier(alterationId: string, multiplier: number): void {
		this.alterationResistanceMultipliers.set(alterationId, multiplier);
	}

	/**
	 * Get the resistance multiplier applied to the damage of an alteration this fighter suffers. Returns 1 if none is set.
	 * @param alterationId
	 */
	public getAlterationResistanceMultiplier(alterationId: string): number {
		return this.alterationResistanceMultipliers.get(alterationId) ?? 1;
	}
}
