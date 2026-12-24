import Player from "../../core/database/game/models/Player";
import { PlayerMissionsInfos } from "../../core/database/game/models/PlayerMissionsInfo";
import { arePetRequirementsValid } from "./OutcomePetRequirements";
import { getNextBedAvailableAt } from "../../core/utils/BedUtils";
import {
	EquippedMainItem, PlayerActiveObjects
} from "../../core/database/game/models/PlayerActiveObjects";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { PetTag } from "../../../../Lib/src/constants/PetConstants";
import { EventOutcomeBadge } from "../../../../Lib/src/types/Badge";
import { PlayerBadgesManager } from "../../core/database/game/models/PlayerBadges";
import {
	isRangeValid, OutcomeRange
} from "./OutcomeRange";
import {
	areConsumedMaterialsOwned, areMaterialsValid, OutcomeMaterialConsumption, OutcomeMaterialsRequirement
} from "./OutcomeMaterials";
import {
	EventTraceReference, EventTraces
} from "./EventTraces";
import {
	isEquipmentCarried, OutcomeEquipment
} from "./OutcomeEquipment";
import { BigEventConstants } from "../../../../Lib/src/constants/BigEventConstants";

/**
 * Enchantment carried by one of the player's equipped weapon and armor
 */
export type OutcomeEnchantmentRequirement = {
	slot?: "weapon" | "armor";
	types?: string[];
	kinds?: string[];
	level?: OutcomeRange;
};

export type OutcomeRequirements = {
	level?: OutcomeRange;
	karma?: OutcomeRange;
	health?: OutcomeRange;
	defense?: OutcomeRange;
	attack?: OutcomeRange;
	speed?: OutcomeRange;

	/**
	 * Fight energy the player has left, in percent of their maximum fight energy (0 to 100)
	 */
	energyPercent?: OutcomeRange;

	/**
	 * Coins the player currently carries
	 */
	money?: OutcomeRange;
	campaignCurrentMissionId?: number;
	validPetTypeIds?: number[];

	/**
	 * The outcome is hidden when the player's pet is one of these types: the outcome hunts, cooks or fights that animal
	 */
	excludedPetTypeIds?: number[];

	/**
	 * The player's pet has at least one of these tags (an ability shared by several pets, such as flying)
	 */
	petTags?: PetTag[];
	petRarity?: OutcomeRange;

	/**
	 * Whether the player owns a pet, available or away on an expedition: false keeps the outcome for a player
	 * who has none, and could adopt one (givePet)
	 */
	hasPet?: boolean;
	validClassIds?: number[];

	/**
	 * Cooking level of the player
	 */
	cookingLevel?: OutcomeRange;

	/**
	 * Total quantity of the player's materials matching the filters (all materials when no filter is set).
	 * The quantity range defaults to at least 1. Materials are only checked, never consumed.
	 */
	materials?: OutcomeMaterialsRequirement;

	/**
	 * At least one equipped weapon or armor (or the given slot only) carries an enchantment matching every filter
	 */
	enchantment?: OutcomeEnchantmentRequirement;

	/**
	 * Upgrade level of the equipped weapon
	 */
	weaponLevel?: OutcomeRange;

	/**
	 * Upgrade level of the equipped armor
	 */
	armorLevel?: OutcomeRange;

	/**
	 * The equipped weapon has at least one of these item tags (blunt, fire, ranged…)
	 */
	weaponTags?: string[];

	/**
	 * What the text tells the player carries: a weapon, a heavy armor. A high stat does not guarantee it, a potion can give it
	 */
	equipment?: OutcomeEquipment[];

	/**
	 * The player owns at least one of these badges (only the badges of EVENT_OUTCOME_BADGES)
	 */
	badges?: EventOutcomeBadge[];

	/**
	 * The intro of this occurrence of the event shows this variant: the player got the outcome that leaves it the last time
	 */
	introVariant?: string;

	/**
	 * The outcome is hidden when the intro of this occurrence shows one of these variants, so that the scene changed by
	 * a trace gives the usual intro back the next time instead of leaving the same trace again
	 */
	excludedIntroVariants?: string[];

	/**
	 * The player carries every one of these traces of other events (the trace of the event itself is `introVariant`).
	 * The event only reads them: their own event alone leaves and removes them
	 */
	traces?: EventTraceReference[];

	/**
	 * The outcome is hidden when the player carries one of these traces of other events
	 */
	excludedTraces?: EventTraceReference[];
};

/**
 * What an outcome asks of the player to be got
 */
type CheckedOutcome = {
	requirements?: OutcomeRequirements;
	consumeMaterials?: OutcomeMaterialConsumption;
	useBed?: boolean;
	tags?: string[];
};

/**
 * Whether the player can pay what the outcome takes: a bed off its cooldown, money not frozen by a debt, the materials
 * it consumes
 * @param outcome
 * @param player
 */
async function canPayOutcome(outcome: Omit<CheckedOutcome, "requirements">, player: Player): Promise<boolean> {
	if (outcome.useBed && getNextBedAvailableAt(player.lastBedUsedAt, new Date()) !== null) {
		return false;
	}

	if (isPaidWithFrozenMoney(outcome.tags, player)) {
		return false;
	}

	return !outcome.consumeMaterials || await areConsumedMaterialsOwned(outcome.consumeMaterials, player);
}

/**
 * Check if the player can get an outcome: they meet its requirements and own the materials it consumes
 * @param outcome - The outcome requirements and consumed materials
 * @param player - The player to check the outcome against
 * @param playerActiveObjects - The player's active objects, used to calculate stats
 * @param traces - The traces the player carries, as read by this occurrence of the event
 */
export async function isOutcomeValidForPlayer(
	outcome: CheckedOutcome,
	player: Player,
	playerActiveObjects: PlayerActiveObjects,
	traces: EventTraces = EventTraces.NONE
): Promise<boolean> {
	if (!await canPayOutcome(outcome, player)) {
		return false;
	}

	const req = outcome.requirements;
	if (!req) {
		return true;
	}

	return traces.matches(req)
		&& areStatRequirementsValid(req, player, playerActiveObjects)
		&& await areProgressionRequirementsValid(req, player);
}

/**
 * Whether the outcome makes the player pay while their money is frozen by a debt at the notary
 * @param tags - The tags of the outcome
 * @param player - The player to check
 */
function isPaidWithFrozenMoney(tags: string[] | undefined, player: Player): boolean {
	return (tags ?? []).includes(BigEventConstants.MONEY_USAGE_TAG) && player.isMoneyFrozen();
}

/**
 * Check the requirements read from the player's own numbers: level, health, karma, fight stats and class
 */
function areStatRequirementsValid(
	req: OutcomeRequirements,
	player: Player,
	playerActiveObjects: PlayerActiveObjects
): boolean {
	const rangeChecks: [OutcomeRange | undefined, number][] = [
		[req.level, player.level],
		[req.health, player.getHealth()],
		[req.karma, player.karma],
		[req.defense, player.getCumulativeDefense(playerActiveObjects)],
		[req.attack, player.getCumulativeAttack(playerActiveObjects)],
		[req.speed, player.getEventSpeed(playerActiveObjects)],
		[req.money, player.money],
		[req.cookingLevel, player.cookingLevel ?? 0],
		[req.weaponLevel, playerActiveObjects.weapon?.itemLevel ?? 0],
		[req.armorLevel, playerActiveObjects.armor?.itemLevel ?? 0]
	];
	return rangeChecks.every(([range, value]) => isRangeValid(range, value))
		&& areEquipmentRequirementsValid(req, player, playerActiveObjects)
		&& (!req.energyPercent || isRangeValid(req.energyPercent, Math.floor(player.getRatioCumulativeEnergy(playerActiveObjects) * 100)))
		&& isClassValid(req.validClassIds, player.class)
		&& isPetOwnershipValid(req.hasPet, player);
}

function areEquipmentRequirementsValid(req: OutcomeRequirements, player: Player, playerActiveObjects: PlayerActiveObjects): boolean {
	return isEnchantmentValid(req.enchantment, playerActiveObjects)
		&& isEquipmentCarried(req.equipment ?? [], player, playerActiveObjects)
		&& (!req.weaponTags || req.weaponTags.some(tag => playerActiveObjects.weapon?.item.tags?.includes(tag)));
}

/**
 * Check the requirements that need a database read: campaign progression and pet
 */
async function areProgressionRequirementsValid(req: OutcomeRequirements, player: Player): Promise<boolean> {
	return await isCampaignMissionValid(req.campaignCurrentMissionId, player)
		&& await arePetRequirementsValid(req, player)
		&& await areMaterialsValid(req.materials, player)
		&& await areBadgesValid(req.badges, player);
}

/**
 * Check if the player owns at least one of the required badges
 * @param badges - The accepted badges
 * @param player - The player to check
 */
async function areBadgesValid(badges: EventOutcomeBadge[] | undefined, player: Player): Promise<boolean> {
	if (!badges) {
		return true;
	}
	const owned = await PlayerBadgesManager.getOfPlayer(player.id);
	return badges.some(badge => owned.includes(badge));
}

/**
 * Check if the player's class is valid, according to the requirements
 * @param validClassIds - The list of valid class IDs
 * @param playerClass - The player's class ID
 */
function isClassValid(validClassIds: number[] | undefined, playerClass: number): boolean {
	if (!validClassIds) {
		return true;
	}
	return validClassIds.includes(playerClass);
}

/**
 * Check whether the player owns a pet as required, wherever the pet is (an expedition does not take it away)
 * @param hasPet - Whether the player must own a pet (true) or none (false)
 * @param player - The player to check
 */
function isPetOwnershipValid(hasPet: boolean | undefined, player: Player): boolean {
	return hasPet === undefined || ((player.petId ?? null) !== null) === hasPet;
}

/**
 * Check if the player's current campaign mission matches the requirement
 * @param requiredCampaignMissionId - The required campaign mission ID
 * @param player - The player to check
 */
async function isCampaignMissionValid(requiredCampaignMissionId: number | undefined, player: Player): Promise<boolean> {
	if (requiredCampaignMissionId === undefined) {
		return true;
	}

	// Get the player's mission info to check their current campaign progression
	const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	return missionInfo.campaignProgression === requiredCampaignMissionId;
}

/**
 * Check if an equipped item carries an enchantment matching every filter of the requirement
 */
function isItemEnchantmentMatching(item: EquippedMainItem | undefined, requirement: OutcomeEnchantmentRequirement): boolean {
	const enchantment = item?.itemEnchantmentId ? ItemEnchantment.getById(item.itemEnchantmentId) : null;
	if (!enchantment) {
		return false;
	}
	const isTypeAllowed = !requirement.types || requirement.types.includes(enchantment.kind.type.id);
	const isKindAllowed = !requirement.kinds || requirement.kinds.includes(enchantment.kind.id);
	return isTypeAllowed && isKindAllowed && isRangeValid(requirement.level, enchantment.level);
}

/**
 * Check if one of the player's equipped weapon and armor carries an enchantment matching the requirement
 * @param requirement - The required slot, enchantment types, kinds and level
 * @param playerActiveObjects - The player's active objects
 */
function isEnchantmentValid(requirement: OutcomeEnchantmentRequirement | undefined, playerActiveObjects: PlayerActiveObjects): boolean {
	if (!requirement) {
		return true;
	}

	const equipped: (EquippedMainItem | undefined)[] = requirement.slot
		? [playerActiveObjects[requirement.slot]]
		: [playerActiveObjects.weapon, playerActiveObjects.armor];
	return equipped.some(item => isItemEnchantmentMatching(item, requirement));
}
