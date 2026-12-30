import type { EventChoiceEffects } from "../../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import type { PossibilityEntry } from "../../data/events/Possibility";
import type { PossibilityOutcomeEntry } from "../../data/events/PossibilityOutcome";
import { InventorySlots } from "../database/game/models/InventorySlot";
import type Player from "../database/game/models/Player";
import {
	getEventFightFleeingAffection, getFightAffectionWarning
} from "./AffectionFight";

export type EventChoice = {
	possibility: PossibilityEntry;
	possibilities: PossibilityEntry[];
	answered: boolean;
};

type DrawnPossibility = {
	possibility: PossibilityEntry;
	randomChoiceAffectionId?: string;
};

function leavesDestinationOpen([, outcome]: PossibilityOutcomeEntry): boolean {
	return !outcome.mapLink && !outcome.mapTypesDestination && !outcome.mapTypesExcludeDestination
		&& !outcome.goBackToPreviousMap && !outcome.forceStayInCity;
}

async function fightWarnings(player: Player, date: Date): Promise<EventChoiceEffects> {
	if (getEventFightFleeingAffection(player, date)) {
		return { fleesFight: true };
	}
	const { weapon } = await InventorySlots.getPlayerActiveObjects(player.id);
	const fight = getFightAffectionWarning(player, weapon.itemEnchantmentId);
	return fight ? { fight } : {};
}

export async function getChoiceEffects(player: Player, offered: PossibilityOutcomeEntry[][], date: Date): Promise<EventChoiceEffects> {
	const effects = player.getAffectionEffects(date);
	if (!effects) {
		return {};
	}
	const outcomes = offered.flat();
	return {
		...effects.masksChoices ? { choicesMasked: true } : {},
		...effects.randomBigEventChoiceChance && offered.length > 1 ? { randomChoice: true } : {},
		...effects.randomDestination && outcomes.some(leavesDestinationOpen) ? { randomDestination: true } : {},
		...outcomes.some(([, outcome]) => outcome.fight) ? await fightWarnings(player, date) : {}
	};
}

/** A random choice only replaces an actual answer, never the timeout outcome. */
export function drawPossibility(player: Player, choice: EventChoice): DrawnPossibility {
	const affection = player.getAffection();
	if (!choice.answered || !affection) {
		return { possibility: choice.possibility };
	}
	const chance = player.getAffectionEffects()?.randomBigEventChoiceChance;
	if (chance === undefined) {
		return { possibility: choice.possibility };
	}
	const others = choice.possibilities.filter(possibility => possibility[0] !== choice.possibility[0]);
	if (!others.length || !RandomUtils.crowniclesRandom.bool(chance)) {
		return { possibility: choice.possibility };
	}
	return {
		possibility: RandomUtils.crowniclesRandom.pick(others),
		randomChoiceAffectionId: affection.id
	};
}
