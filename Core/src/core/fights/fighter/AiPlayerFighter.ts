import { PlayerBaseFighter } from "./PlayerBaseFighter";
import { Player } from "../../database/game/models/Player";
import { InventorySlots } from "../../database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../../database/game/models/PlayerActiveObjects";
import { FightView } from "../FightView";
import { RandomUtils } from "../../../../../Lib/src/utils/RandomUtils";
import { Class } from "../../../data/Class";
import {
	FightAction, FightActionDataController
} from "../../../data/FightAction";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ClassBehavior, getAiClassBehavior
} from "../AiBehaviorController";
import PetEntity, { PetEntities } from "../../database/game/models/PetEntity";
import { FighterStatus } from "../FighterStatus";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";
import { PetConstants } from "../../../../../Lib/src/constants/PetConstants";
import { PetUtils } from "../../utils/PetUtils";
import { ItemConstants } from "../../../../../Lib/src/constants/ItemConstants";
import { getFightAffection } from "../../alterations/AffectionFight";
import { PlayerTalismansManager } from "../../database/game/models/PlayerTalismans";

type AiPlayerFighterOptions = {
	allowPotionConsumption?: boolean;
	withoutConsequences?: boolean;
	levelCap?: number;
	preloadedActiveObjects?: PlayerActiveObjects;
	preloadedPetEntity?: PetEntity | null;

	// Replaces the behavior of the class (and its defense personality)
	classBehavior?: ClassBehavior;
};

/**
 * Fighter
 * Class representing an AI-controlled player in a fight
 */
export class AiPlayerFighter extends PlayerBaseFighter {
	private class: Class;

	private readonly classBehavior: ClassBehavior | undefined;

	private glory!: number;

	private readonly allowPotionConsumption: boolean;

	private readonly withoutConsequences: boolean;

	private readonly preloadedActiveObjects?: PlayerActiveObjects;

	private readonly preloadedPetEntity?: PetEntity | null;

	public constructor(player: Player, playerClass: Class, options: AiPlayerFighterOptions = {}) {
		super(player, FightActionDataController.instance.getListById(playerClass.fightActionsIds), options.levelCap);
		this.fightRole = FightConstants.FIGHT_ROLES.DEFENDER;
		this.class = playerClass;
		this.classBehavior = options.classBehavior ?? getAiClassBehavior(playerClass.id, player.defensePersonality);
		this.allowPotionConsumption = options.allowPotionConsumption ?? true;
		this.withoutConsequences = options.withoutConsequences ?? false;
		this.preloadedActiveObjects = options.preloadedActiveObjects;
		this.preloadedPetEntity = options.preloadedPetEntity;
	}

	/**
	 * Function called when the fight starts
	 * @param _fightView
	 * @param startStatus The first status of a player
	 * @param response The response packets
	 */
	async startFight(_fightView: FightView, startStatus: FighterStatus, response: CrowniclesPacket[]): Promise<void> {
		this.status = startStatus;
		if (this.allowPotionConsumption) {
			await this.consumeFightPotionIfNeeded(response, FightConstants.POTION_NO_DRINK_PROBABILITY.AI);
		}
	}


	/**
	 * Load the pet entity for the fighter based on availability
	 */
	private async loadPetEntity(): Promise<void> {
		if (this.preloadedPetEntity !== undefined) {
			this.pet = this.preloadedPetEntity ?? undefined;
			return;
		}

		if (!this.player.petId) {
			this.pet = undefined;
			return;
		}

		// Check if pet is available based on fight role
		const petAvailabilityContext = this.fightRole === FightConstants.FIGHT_ROLES.ATTACKER
			? PetConstants.AVAILABILITY_CONTEXT.ATTACK_FIGHT
			: PetConstants.AVAILABILITY_CONTEXT.DEFENSE_FIGHT;
		const isPetAvailable = await PetUtils.isPetAvailable(this.player, petAvailabilityContext);
		this.pet = isPetAvailable ? await PetEntities.getById(this.player.petId) ?? undefined : undefined;
	}

	/**
	 * Whether the veil talisman hides the affection of the attacked player, which then does nothing in the fight.
	 * The talismans are only read for a defender whose affection counts: the king guards have neither
	 */
	private async isAffectionVeiled(): Promise<boolean> {
		return this.fightRole === FightConstants.FIGHT_ROLES.DEFENDER
			&& getFightAffection(this.player, this.fightRole) !== null
			&& (await PlayerTalismansManager.getOfPlayer(this.player.id)).hasVeilTalisman;
	}

	/**
	 * The fighter loads its various stats
	 * @param isPvE True if the fight is against a monster (PVE), false against another player (PVP)
	 */
	public async loadStats(isPvE = false): Promise<void> {
		const playerActiveObjects: PlayerActiveObjects = this.preloadedActiveObjects ?? await InventorySlots.getPlayerActiveObjects(this.player.id);
		this.stats.maxEnergy = this.player.getMaxCumulativeEnergy(playerActiveObjects, this.level);
		this.stats.energy = this.stats.maxEnergy;
		this.loadCombatStats(playerActiveObjects, isPvE, !this.withoutConsequences);
		if (!this.withoutConsequences && !await this.isAffectionVeiled()) {
			this.loadAffection(playerActiveObjects);
		}
		this.glory = this.player.getGloryPoints();
		this.metallicItemCount = await this.countItemsWithTag(ItemConstants.TAGS.METALLIC);
		await this.loadPetEntity();
	}

	/**
	 * Send the embed to choose an action
	 * @param fightView
	 * @param response
	 */
	async chooseAction(fightView: FightView, response: CrowniclesPacket[]): Promise<void> {
		fightView.displayAiChooseAction(response, RandomUtils.randInt(800, 2500));

		const classBehavior = this.classBehavior;

		// Use the behavior script to choose an action
		let fightAction: FightAction;

		if (classBehavior) {
			fightAction = classBehavior.chooseAction(this, fightView);
		}
		else {
			// Fallback to a simple attack if no behavior is defined
			fightAction = FightActionDataController.instance.getById("simpleAttack")!;
		}
		await fightView.fightController.executeFightAction(fightAction, true, response);
	}

	endFight(_winner: boolean, _response: CrowniclesPacket[], _bug: boolean, _turnCount: number): Promise<void> {
		return Promise.resolve();
	}

	unblock(): void {
		// Not needed for AI players, they are not blocked during the fight
	}
}
