/*
 * What a player sees of the sky: through the telescope, or in the crater of a fireball
 */
import Player from "../database/game/models/Player";
import {
	SkyEvent, SkyEvents
} from "../database/game/models/SkyEvent";
import { PlayerSkyObservations } from "../database/game/models/PlayerSkyObservation";
import PetEntity from "../database/game/models/PetEntity";
import { PetExpeditions } from "../database/game/models/PetExpedition";
import { Materials } from "../database/game/models/Material";
import { MaterialDataController } from "../../data/Material";
import { updateCollectMaterialsMission } from "../utils/MaterialLootUtils";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	OBSERVABLE_SKY_EVENT_TYPES, ObservableSkyEventType, SKY_EVENT_TYPES, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import {
	SkyCraterLoot, SkyReward
} from "../../../../Lib/src/types/SkyEvent";
import {
	AuroraPetResult, SkyObservationResult
} from "../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { MaterialRarity } from "../../../../Lib/src/types/MaterialRarity";
import { MaterialQuantity } from "../../../../Lib/src/types/MaterialQuantity";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { isUnderAurora } from "./SkyZone";
import { craterLoot } from "./SkyPlanning";
import {
	getSkyNotebookProgress, giveSkyRewardUnderLock, rewardSkyNotebookUnderLock
} from "./SkyRewards";

function isObservableFrom(player: Player, event: SkyEvent): boolean {
	return event.type !== SKY_EVENT_TYPES.AURORA || isUnderAurora(player, event);
}

/**
 * The running event the player has not observed yet, the rarest first
 */
export async function findEventToObserve(player: Player, now: Date): Promise<SkyEvent | null> {
	const running = await SkyEvents.getActive(OBSERVABLE_SKY_EVENT_TYPES, now);
	const priority = (event: SkyEvent): number => OBSERVABLE_SKY_EVENT_TYPES.indexOf(event.type as ObservableSkyEventType);
	for (const event of running.sort((a, b) => priority(a) - priority(b))) {
		if (isObservableFrom(player, event) && !await PlayerSkyObservations.hasObserved(player.id, event.id)) {
			return event;
		}
	}
	return null;
}

function observationReward(event: SkyEvent): SkyReward {
	const base = SkyConstants.OBSERVATION_REWARDS[event.type as ObservableSkyEventType];
	const multiplier = event.isHazardous() ? SkyConstants.HAZARDOUS_REWARD_MULTIPLIER : 1;
	return {
		money: base.money * multiplier,
		experience: base.experience * multiplier
	};
}

/**
 * A pet away on an expedition does not watch the aurora: its master is told so, unless it already has the colors
 */
function missedAurora(pet: PetEntity): AuroraPetResult | undefined {
	if (pet.iridescent) {
		return undefined;
	}
	return {
		pet: pet.getBasicInfo(), becameIridescent: false, away: true
	};
}

/**
 * The pet watching the aurora may keep its colors, more often when attached to its master
 * @param pet - Locked pet, without the colors yet
 * @returns whether it kept them
 */
async function keepAuroraColorsUnderLock(pet: Locked<PetEntity>): Promise<boolean> {
	const chance = pet.getLoveLevelNumber() === PetConstants.LOVE_LEVEL.TRAINED
		? SkyConstants.AURORA.IRIDESCENCE_CHANCE.ATTACHED
		: SkyConstants.AURORA.IRIDESCENCE_CHANCE.DEFAULT;
	if (!RandomUtils.crowniclesRandom.bool(chance)) {
		return false;
	}
	pet.iridescent = true;
	await pet.save();
	return true;
}

/**
 * What the aurora does to the pet of the player
 * @param player - Locked player, whose pet entity is locked too
 * @param pet - Locked pet of the player
 */
async function auroraTouchesPetUnderLock(player: Locked<Player>, pet: Locked<PetEntity> | null): Promise<AuroraPetResult | undefined> {
	// The locked pet must still be the one of the player
	if (pet?.id !== player.petId || !pet) {
		return undefined;
	}
	if (await PetExpeditions.getActiveExpeditionForPlayer(player.id)) {
		return missedAurora(pet);
	}
	const becameIridescent = !pet.iridescent && await keepAuroraColorsUnderLock(pet);
	return {
		pet: pet.getBasicInfo(), becameIridescent
	};
}

/**
 * Observe an event: record it, reward it, and complete the steps of the notebook. Must be called under the lock of the
 * player, of their missions and of their pet
 * @returns undefined when the player already observed this event
 */
export async function observeSkyEventUnderLock(
	player: Locked<Player>,
	response: CrowniclesPacket[],
	event: SkyEvent,
	pet: Locked<PetEntity> | null
): Promise<SkyObservationResult | undefined> {
	if (await PlayerSkyObservations.hasObserved(player.id, event.id)) {
		return undefined;
	}
	const stepsBefore = await getSkyNotebookProgress(player);
	await PlayerSkyObservations.record(player.id, event);
	const reward = await giveSkyRewardUnderLock(player, response, observationReward(event));
	const auroraPet = event.type === SKY_EVENT_TYPES.AURORA ? await auroraTouchesPetUnderLock(player, pet) : undefined;
	const questReward = await rewardSkyNotebookUnderLock(player, response, stepsBefore);
	return {
		event: event.toView(),
		reward,
		...questReward ? { questReward } : {},
		...auroraPet ? { auroraPet } : {}
	};
}

function rollRareMaterials(count: number): MaterialQuantity[] {
	const materials = MaterialDataController.instance.getLootableMaterials()
		.filter(material => material.rarity === MaterialRarity.RARE);
	const loot = new Map<number, number>();
	for (let i = 0; i < count; i++) {
		const materialId = Number(RandomUtils.crowniclesRandom.pick(materials).id);
		loot.set(materialId, (loot.get(materialId) ?? 0) + 1);
	}
	return [...loot].map(([materialId, quantity]) => ({
		materialId, quantity
	}));
}

/**
 * Search the crater of a fireball: rare materials and meteoric iron, more for a stronger impact.
 * Must be called under the lock of the player and of their missions
 */
export async function searchCraterUnderLock(
	player: Locked<Player>,
	response: CrowniclesPacket[],
	fireball: SkyEvent
): Promise<{
	loot: SkyCraterLoot; questReward?: SkyReward;
}> {
	const stepsBefore = await getSkyNotebookProgress(player);
	await PlayerSkyObservations.record(player.id, fireball);

	const tier = craterLoot(fireball.getPayload<typeof SKY_EVENT_TYPES.FIREBALL>().impactEnergy);
	const loot: SkyCraterLoot = [
		{
			materialId: SkyConstants.FIREBALL.METEORIC_IRON_MATERIAL_ID, quantity: tier.meteoricIron
		},
		...rollRareMaterials(tier.rareMaterials)
	];
	for (const {
		materialId, quantity
	} of loot) {
		await Materials.giveMaterial(player.id, materialId, quantity);
	}
	await updateCollectMaterialsMission(player, response, loot);

	const questReward = await rewardSkyNotebookUnderLock(player, response, stepsBefore);
	return {
		loot,
		...questReward ? { questReward } : {}
	};
}
