import InventorySlot from "../../core/database/game/models/InventorySlot";
import { Potion } from "../../data/Potion";
import { NO_STAT_COMPARISON } from "../../../../Lib/src/types/StatValues";
import type { Effect } from "../../../../Lib/src/types/Effect";
import type { SupportItemDetails } from "../../../../Lib/src/types/SupportItemDetails";
import type { ReactionCollectorDrinkReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorDrink";

export type DrinkChoice = {
	potionSlot: InventorySlot;
	secondSlot?: number;
	reaction: ReactionCollectorDrinkReaction;
};

export function buildPotionDisplayPacket(item: InventorySlot): ReturnType<Potion["getDisplayPacket"]> {
	return (item.getItem() as Potion).getDisplayPacket(NO_STAT_COMPARISON, item.remainingPotionUsages ?? undefined);
}

function buildTreatmentChoices(potionSlot: InventorySlot, potion: SupportItemDetails, slots: InventorySlot[], affection: Effect | null): DrinkChoice[] {
	if (!potion.remedy || !affection?.isCuredBy(potion.remedy)) {
		return [];
	}
	const remaining = affection.partialCureOf(potion.remedy);
	const affectionId = affection.id;
	const choices: DrinkChoice[] = [
		{
			potionSlot,
			reaction: {
				potion,
				cure: {
					affectionId, doses: 1, ...remaining ? { remainingAffectionId: remaining.id } : {}
				}
			}
		}
	];
	const second = slots.find(slot => slot.itemId === potion.id && slot.slot !== potionSlot.slot);
	if (second && affection.canFinishWithSecondDose(potion.remedy)) {
		choices.push({
			potionSlot,
			secondSlot: second.slot,
			reaction: {
				potion,
				cure: {
					affectionId, doses: 2
				}
			}
		});
	}
	return choices;
}

export function buildDrinkChoices(slots: InventorySlot[], affection: Effect | null): DrinkChoice[] {
	const treatments: DrinkChoice[] = [];
	const ordinary: DrinkChoice[] = [];
	const offered = new Set<number>();
	for (const potionSlot of slots) {
		const potion = buildPotionDisplayPacket(potionSlot);
		if (!potion.remedy) {
			ordinary.push({
				potionSlot, reaction: { potion }
			});
		}
		else if (!offered.has(potion.id)) {
			offered.add(potion.id);
			treatments.push(...buildTreatmentChoices(potionSlot, potion, slots, affection));
		}
	}
	return [...treatments, ...ordinary];
}
