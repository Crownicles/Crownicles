import type Player from "../../core/database/game/models/Player";
import PetEntity, { PetEntities } from "../../core/database/game/models/PetEntity";
import { PetUtils } from "../../core/utils/PetUtils";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { PetDataController } from "../Pet";
import { isRangeValid } from "./OutcomeRange";
import type { OutcomeRequirements } from "./OutcomeRequirements";

type PetRequirements = Pick<OutcomeRequirements, "validPetTypeIds" | "excludedPetTypeIds" | "petRarity" | "petTags">;

/** A pet on an expedition only participates with the clone talisman. */
export async function getAvailablePetEntity(player: Player): Promise<PetEntity | null> {
	if (!player.petId || !await PetUtils.isPetAvailable(player, PetConstants.AVAILABILITY_CONTEXT.BIG_EVENT)) {
		return null;
	}
	return await PetEntities.getById(player.petId);
}

function matchesPetData(typeId: number, req: PetRequirements): boolean {
	if (!req.petRarity && !req.petTags) {
		return true;
	}
	const pet = PetDataController.instance.getById(typeId);
	if (!pet || !isRangeValid(req.petRarity, pet.rarity)) {
		return false;
	}
	return !req.petTags || req.petTags.some(tag => pet.hasTag(tag));
}

/** Resolve availability once, so every filter checks the same pet. */
export async function arePetRequirementsValid(req: PetRequirements, player: Player): Promise<boolean> {
	const requiresPet = [
		req.validPetTypeIds,
		req.petRarity,
		req.petTags
	].some(Boolean);
	if (!requiresPet && !req.excludedPetTypeIds) {
		return true;
	}
	const pet = await getAvailablePetEntity(player);
	if (!pet) {
		return !requiresPet;
	}
	if (req.validPetTypeIds && !req.validPetTypeIds.includes(pet.typeId)) {
		return false;
	}
	return !req.excludedPetTypeIds?.includes(pet.typeId) && matchesPetData(pet.typeId, req);
}
