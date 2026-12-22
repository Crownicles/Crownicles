import { PlayerBaseFighter } from "./PlayerBaseFighter";
import Player from "../../database/game/models/Player";
import { InventorySlots } from "../../database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../../database/game/models/PlayerActiveObjects";
import { BlockingUtils } from "../../utils/BlockingUtils";
import { BlockingConstants } from "../../../../../Lib/src/constants/BlockingConstants";
import { FightView } from "../FightView";
import { MissionsController } from "../../missions/MissionsController";
import { MissionSlots } from "../../database/game/models/MissionSlot";
import { getDayNumber } from "../../../../../Lib/src/utils/TimeUtils";
import { NumberChangeReason } from "../../../../../Lib/src/constants/LogsConstants";
import { FighterStatus } from "../FighterStatus";
import { Maps } from "../../maps/Maps";
import { RandomUtils } from "../../../../../Lib/src/utils/RandomUtils";
import { PVEConstants } from "../../../../../Lib/src/constants/PVEConstants";
import { Class } from "../../../data/Class";
import {
	FightAction, FightActionDataController
} from "../../../data/FightAction";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { PetEntities } from "../../database/game/models/PetEntity";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";
import { PetConstants } from "../../../../../Lib/src/constants/PetConstants";
import { PetUtils } from "../../utils/PetUtils";
import { ItemConstants } from "../../../../../Lib/src/constants/ItemConstants";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { resolveFighterAffection } from "../../alterations/AffectionFight";
import { isVeiled } from "../actions/VeiledFighter";
import { VeilTalismanConstants } from "../../../../../Lib/src/constants/VeilTalismanConstants";

export type PveMemberStats = {
	attack: number; speed: number;
};

type PlayerFighterOptions = {

	// Full energy, no potion, no energy loss and no missions (friendly fights)
	withoutConsequences?: boolean;

	// Level above which the fighter is capped (friendly fights)
	levelCap?: number;

	// Affection the fight is fought with, whatever the one the player has in the adventure (the duel of the veil talisman)
	imposedAffection?: Effect;

	// Whether Brann throws the veil to the player when the fight goes wrong (the duel of the veil talisman)
	receivesVeil?: boolean;
};

/**
 * Fighter
 * Class representing a human-controlled player in a fight
 */
export class PlayerFighter extends PlayerBaseFighter {
	protected pveMembers: PveMemberStats[] = [];

	protected pveMembersLoaded = false;

	protected petAssisted: boolean;

	private readonly withoutConsequences: boolean;

	private readonly imposedAffection?: Effect;

	private readonly receivesVeil: boolean;

	public constructor(player: Player, playerClass: Class, options: PlayerFighterOptions = {}) {
		super(player, FightActionDataController.instance.getListById(playerClass.fightActionsIds), options.levelCap);
		this.petAssisted = false;
		this.withoutConsequences = options.withoutConsequences ?? false;
		this.imposedAffection = options.imposedAffection;
		this.receivesVeil = options.receivesVeil ?? false;
	}

	/**
	 * Brann throws the veil once, as soon as the player lost enough energy
	 */
	override getOpeningAction(): FightAction | null {
		if (!this.receivesVeil || isVeiled(this) || this.getEnergy() >= this.getMaxEnergy() * VeilTalismanConstants.AWAKENING_ENERGY_RATIO) {
			return null;
		}
		return FightActionDataController.instance.getById(VeilTalismanConstants.AWAKENING_ACTION_ID) ?? null;
	}

	/**
	 * Mark that the pet has assisted during the fight
	 */
	public markPetAssisted(): void {
		this.petAssisted = true;
	}

	/**
	 * Check if the pet has assisted during the fight
	 */
	public hasPetAssisted(): boolean {
		return this.petAssisted;
	}

	/**
	 * Function called when the fight starts
	 * @param _fightView The fight view
	 * @param startStatus The first status of a player
	 * @param response The response packets
	 */
	async startFight(_fightView: FightView, startStatus: FighterStatus, response: CrowniclesPacket[]): Promise<void> {
		this.status = startStatus;

		if (!this.withoutConsequences) {
			await this.consumeFightPotionIfNeeded(response, FightConstants.POTION_NO_DRINK_PROBABILITY.PLAYER);
		}
		this.block();
	}

	/**
	 * Function called when the fight ends
	 * @param winner Indicate if the fighter is the winner
	 * @param response
	 * @param bug Indicate if the fight is bugged
	 * @param turnCount The number of turns that the fight lasted
	 */
	async endFight(winner: boolean, response: CrowniclesPacket[], bug: boolean, turnCount: number): Promise<void> {
		if (this.withoutConsequences) {
			return;
		}
		await this.player.reload();
		const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(this.player.id);
		this.player.setEnergyLost(this.stats.maxEnergy! - this.stats.energy!, NumberChangeReason.FIGHT, playerActiveObjects);
		await this.player.save();

		if (bug) {
			return;
		}

		await this.manageMissionsOf(response);

		if (this.petAssisted) {
			await MissionsController.update(this.player, response, {
				missionId: "petAssistedFight"
			});
		}

		if (winner) {
			await MissionsController.update(this.player, response, {
				missionId: "fightHealthPercent",
				params: {
					remainingPercent: this.stats.energy! / this.stats.maxEnergy!
				}
			});
			await MissionsController.update(this.player, response, {
				missionId: "finishWithAttack",
				params: {
					lastAttack: this.fightActionsHistory.at(-1)?.id
				}
			});
			await MissionsController.update(this.player, response, {
				missionId: "fightMinTurns",
				params: { turnCount }
			});
		}
	}

	/**
	 * Allow a fighter to unblock itself
	 */
	unblock(): void {
		BlockingUtils.unblockPlayer(this.player.keycloakId, BlockingConstants.REASONS.FIGHT);
	}

	/**
	 * The fighter loads its various stats
	 * @param isPvE True if the fight is against a monster (PVE), false against another player (PVP)
	 */
	public async loadStats(isPvE = false): Promise<void> {
		const playerActiveObjects: PlayerActiveObjects = await InventorySlots.getPlayerActiveObjects(this.player.id);
		this.stats.maxEnergy = this.player.getMaxCumulativeEnergy(playerActiveObjects, this.level);
		this.stats.energy = this.withoutConsequences
			? this.stats.maxEnergy
			: this.player.getCumulativeEnergy(playerActiveObjects);
		this.loadCombatStats(playerActiveObjects, isPvE, !this.withoutConsequences);
		if (this.imposedAffection) {
			this.setAffection(resolveFighterAffection(this.imposedAffection, null));
		}
		else if (!this.withoutConsequences) {
			this.loadAffection(playerActiveObjects);
		}
		this.metallicItemCount = await this.countItemsWithTag(ItemConstants.TAGS.METALLIC);
		if (this.player.petId) {
			// Check if pet is available based on fight role
			const petAvailabilityContext = this.fightRole === FightConstants.FIGHT_ROLES.ATTACKER
				? PetConstants.AVAILABILITY_CONTEXT.ATTACK_FIGHT
				: PetConstants.AVAILABILITY_CONTEXT.DEFENSE_FIGHT;
			const isPetAvailable = await PetUtils.isPetAvailable(this.player, petAvailabilityContext);
			if (isPetAvailable) {
				this.pet = await PetEntities.getById(this.player.petId) ?? undefined;
			}
		}
	}

	/**
	 * Allow a fighter to block itself
	 */
	public block(): void {
		BlockingUtils.blockPlayer(this.player.keycloakId, BlockingConstants.REASONS.FIGHT);
	}

	/**
	 * Send the embed to choose an action
	 * @param fightView
	 * @param response
	 */
	async chooseAction(fightView: FightView, response: CrowniclesPacket[]): Promise<void> {
		const actions: Map<string, FightAction> = new Map(this.availableFightActions);

		// Add guild attack if on PVE island and members are here
		if (Maps.isOnPveIsland(this.player)) {
			if (!this.pveMembersLoaded) {
				this.pveMembersLoaded = true;
				const members = await Maps.getGuildMembersOnPveIsland(this.player);
				for (const member of members) {
					const {
						attack, speed
					} = member.getCumulativeStats(await InventorySlots.getMainSlotsItems(member.id));
					this.pveMembers.push({
						attack, speed
					});
				}
			}

			if (this.pveMembers.length !== 0 && RandomUtils.crowniclesRandom.realZeroToOneInclusive() < PVEConstants.GUILD_ATTACK_PROBABILITY) {
				actions.set("guildAttack", FightActionDataController.instance.getById("guildAttack")!);
			}
		}
		fightView.displayFightActionMenu(response, this, actions);
	}

	/**
	 * Get the members of the player's guild on the island of the fighter
	 */
	public getPveMembersOnIsland(): PveMemberStats[] {
		return this.pveMembers;
	}

	/**
	 * Check the fight action history of a fighter
	 * @param response
	 */
	protected async checkFightActionHistory(response: CrowniclesPacket[]): Promise<void> {
		const playerFightActionsHistory: Map<string, number> = this.getFightActionCount();

		// Iterate on each action in the history
		for (const [action, count] of playerFightActionsHistory) {
			await MissionsController.update(this.player, response, {
				missionId: "fightAttacks",
				count,
				params: { attackType: action }
			});
		}
	}

	/**
	 * Manage the mission of a fighter
	 * @param response
	 */
	protected async manageMissionsOf(response: CrowniclesPacket[]): Promise<void> {
		await this.checkFightActionHistory(response);

		await MissionsController.update(this.player, response, { missionId: "anyFight" });

		const slots = await MissionSlots.getOfPlayer(this.player.id);
		for (const slot of slots) {
			if (slot.missionId === "fightStreak") {
				const lastDay = slot.saveBlob ? slot.saveBlob.readInt32LE() : 0;
				const currDay = getDayNumber();
				if (lastDay === currDay - 1) {
					await MissionsController.update(this.player, response, { missionId: "fightStreak" });
				}
				else if (lastDay !== currDay) {
					await MissionsController.update(this.player, response, {
						missionId: "fightStreak",
						count: 1,
						set: true
					});
				}
			}
		}
	}
}
