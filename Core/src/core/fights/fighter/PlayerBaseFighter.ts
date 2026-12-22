import { Fighter } from "./Fighter";
import { Player } from "../../database/game/models/Player";
import {
	InventorySlot, InventorySlots
} from "../../database/game/models/InventorySlot";
import { Potion } from "../../../data/Potion";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { checkDrinkPotionMissions } from "../../utils/ItemUtils";
import PetEntity from "../../database/game/models/PetEntity";
import { FightAction } from "../../../data/FightAction";
import {
	FightConstants, FightRole
} from "../../../../../Lib/src/constants/FightConstants";
import {
	EquippedMainItemSlot, PlayerActiveObjects
} from "../../database/game/models/PlayerActiveObjects";
import { EnchantmentUtils } from "../../utils/EnchantmentUtils";
import { EnchantmentConstants } from "../../../../../Lib/src/constants/EnchantmentConstants";
import { StatValues } from "../../../../../Lib/src/types/StatValues";
import { getFighterAffection } from "../../alterations/AffectionFight";

/**
 * Base class for player fighters (human-controlled or AI)
 * Contains shared logic for potion consumption and pet handling
 */
export abstract class PlayerBaseFighter extends Fighter {
	public player: Player;

	public pet?: PetEntity;

	public metallicItemCount = 0;

	protected fightRole: FightRole = FightConstants.FIGHT_ROLES.ATTACKER;

	// Equipment the fight stats were loaded with: the gear removed during the fight is computed from it
	private loadedEquipment?: {
		activeObjects: PlayerActiveObjects;
		includePotion: boolean;
	};

	/**
	 * @param player
	 * @param availableFightActions
	 * @param levelCap When set, the fighter is fought at this level if the player is above it (friendly fights)
	 */
	protected constructor(player: Player, availableFightActions: FightAction[], levelCap?: number) {
		super(levelCap === undefined ? player.level : Math.min(player.level, levelCap), availableFightActions);
		this.player = player;
	}

	/**
	 * Get the glory value that should be displayed for this fighter.
	 */
	public getDisplayedGloryPoints(): number | undefined {
		return this.player.getGloryPoints();
	}

	/**
	 * Get the share of the fight stats the equipped weapon or armor provides, enchantments and rounding included,
	 * from the equipment the stats were loaded with, or `null` while the stats are not loaded
	 * @param slot
	 */
	public getEquippedMainItemStatsContribution(slot: EquippedMainItemSlot): StatValues | null {
		if (!this.loadedEquipment) {
			return null;
		}
		return this.player.getMainItemStatsContribution(this.loadedEquipment.activeObjects, slot, {
			includePotion: this.loadedEquipment.includePotion,
			level: this.level
		});
	}

	/**
	 * Count the items of the fighter having the given tag
	 * @param tag
	 */
	protected async countItemsWithTag(tag: string): Promise<number> {
		return await InventorySlots.countObjectsOfPlayer(this.player.id, tag);
	}

	/**
	 * Set the fight role (attacker or defender)
	 * This affects whether the pet can participate if on expedition
	 * @param role The role of the fighter in this fight
	 */
	public setFightRole(role: FightRole): void {
		this.fightRole = role;
	}

	/**
	 * Apply the alteration damage multiplier granted by the equipped weapon's enchantment, if any
	 * (burned/frozen/poisoned damage-over-time boosts), and the matching resistance against the opposite
	 * element's alteration (e.g. a fire enchantment boosts burned damage and resists frozen damage).
	 * @param playerActiveObjects
	 */
	protected applyWeaponAlterationEnchantment(playerActiveObjects: PlayerActiveObjects): void {
		const match = EnchantmentUtils.getWeaponAlterationEnchantment(playerActiveObjects.weapon.itemEnchantmentId);
		if (match) {
			this.setAlterationMultiplier(match.alterationId, match.multiplier);
			this.setAlterationResistanceMultiplier(match.protectedAlterationId, EnchantmentConstants.DOT_ENCHANT_RESISTANCE_MULTIPLIER);
		}
	}

	/**
	 * Load the combat stats shared by human-controlled and AI-controlled player fighters
	 * (attack, defense, speed, breath, breath regen and weapon alteration enchantment).
	 * Energy is loaded separately by each subclass, as it is computed differently for AI fighters.
	 * @param playerActiveObjects
	 * @param isPvE True if the fight is against a monster (PVE), false against another player (PVP)
	 */
	protected loadCombatStats(playerActiveObjects: PlayerActiveObjects, isPvE: boolean, includePotion = true): void {
		const {
			player, stats, level
		} = this;
		const cumulativeStats = player.getCumulativeStats(playerActiveObjects, {
			includePotion, level
		});
		stats.attack = cumulativeStats.attack;
		stats.defense = cumulativeStats.defense;
		stats.speed = cumulativeStats.speed;
		this.loadedEquipment = {
			activeObjects: playerActiveObjects, includePotion
		};
		stats.breath = player.getBaseBreath(playerActiveObjects);
		stats.maxBreath = player.getMaxBreath(playerActiveObjects);
		stats.breathRegen = player.getBreathRegen();
		this.setEnchantmentDamageDealtMultiplier(EnchantmentUtils.getOutgoingDamageMultiplier(playerActiveObjects, isPvE));
		this.setEnchantmentDamageTakenMultiplier(EnchantmentUtils.getIncomingDamageMultiplier(playerActiveObjects));
		this.applyWeaponAlterationEnchantment(playerActiveObjects);
	}

	/**
	 * Give the fighter the affection of its player counting in this fight, in attack or in defense, with what it does given
	 * the enchantment of the equipped weapon. Never called for the friendly fights, which ignore the affections
	 * @param playerActiveObjects
	 */
	protected loadAffection(playerActiveObjects: PlayerActiveObjects): void {
		const affection = getFighterAffection(this.player, this.fightRole, playerActiveObjects.weapon.itemEnchantmentId);
		if (affection) {
			this.setAffection(affection);
		}
	}

	/**
	 * Get the current remaining usages for a potion slot
	 * @param potionSlot The inventory slot containing the potion
	 * @param potion The potion data
	 * @returns The current remaining usages
	 */
	protected getRemainingUsages(potionSlot: InventorySlot, potion: Potion): number {
		const storedUsages = potionSlot.remainingPotionUsages;
		if (storedUsages && storedUsages > 0) {
			return storedUsages;
		}
		return potion.usages || 1;
	}

	/**
	 * Consume a fight potion if applicable, decrementing usage count
	 * @param response The response packets
	 * @param skipProbability Probability that the potion consumption will be skipped (0 = always consume, 1 = never consume)
	 */
	protected async consumeFightPotionIfNeeded(response: CrowniclesPacket[], skipProbability: number): Promise<void> {
		if (Math.random() < skipProbability) {
			return;
		}

		const inventorySlots = await InventorySlots.getOfPlayer(this.player.id);
		const potionSlot = inventorySlots.find(slot => slot.isPotion() && slot.isEquipped());
		if (!potionSlot) {
			return;
		}

		const drankPotion = potionSlot.getItem() as Potion;
		if (!drankPotion.isFightPotion()) {
			return;
		}

		const currentUsages = this.getRemainingUsages(potionSlot, drankPotion) - 1;
		if (currentUsages > 0) {
			potionSlot.remainingPotionUsages = currentUsages;
			await potionSlot.save();
		}
		else {
			await this.player.drinkPotion(potionSlot.slot);
			await this.player.save();
		}
		await checkDrinkPotionMissions(response, this.player, drankPotion, inventorySlots);
	}
}
