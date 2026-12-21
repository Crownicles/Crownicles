import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { AlterationConstants } from "../../../../Lib/src/constants/AlterationConstants";
import {
	AffectionEffects, ExtraDamage, HealthAffectionShare
} from "../../../../Lib/src/types/AlterationTypes";
import type { HealthChange } from "../database/game/EditValueParameters";

/**
 * Health changes that are neither a loss nor a heal for the affection of the player:
 * - the rescale of the health when the class changes keeps the ratio of the health;
 * - the respawn of a knocked out player belongs to the death (#5189);
 * - the spread health loss is the affection itself.
 */
const HEALTH_CHANGES_IGNORING_AFFECTIONS: ReadonlySet<NumberChangeReason> = new Set([
	NumberChangeReason.CLASS,
	NumberChangeReason.RESPAWN,
	NumberChangeReason.AFFECTION
]);

export type AffectionHealthChangeInput = {
	amount: number;

	// Health of the player before the change, capped to the max health
	health: number;
	maxHealth: number;

	// The affection of the player while it lasts with what it does, null otherwise
	affection: AffectionOfHealthChange | null;
	reason: NumberChangeReason;
};

/**
 * The affection changing the health, with what it does at that moment: its inherited effects and the softening of
 * the equipped weapon included
 */
export type AffectionOfHealthChange = {
	id: string;
	effects: AffectionEffects;
};

export type AffectionHealthChange = {
	amount: number;

	// Present when the affection changed the amount
	share?: HealthAffectionShare;
};

function applyFragile(amount: number, affection: AffectionOfHealthChange): number {
	if (!affection.effects.fragile) {
		return amount;
	}
	return -Math.ceil(-amount * AlterationConstants.FRAGILE_HEALTH_LOSS_MULTIPLIER);
}

function applyHealingMultiplier(amount: number, affection: AffectionOfHealthChange): number {
	const multiplier = affection.effects.healingMultiplier;
	return multiplier === undefined ? amount : Math.round(amount * multiplier);
}

/**
 * Heals never bring the health above the cap of the affection, and never lower it either
 */
function applyMaxHealthRatio(amount: number, input: AffectionHealthChangeInput, affection: AffectionOfHealthChange): number {
	const ratio = affection.effects.maxHealthRatio;
	if (ratio === undefined) {
		return amount;
	}
	const cap = Math.floor(input.maxHealth * ratio);
	return Math.max(0, Math.min(amount, cap - input.health));
}

function applyAffectionToAmount(input: AffectionHealthChangeInput, affection: AffectionOfHealthChange): number {
	if (input.amount < 0) {
		return applyFragile(input.amount, affection);
	}
	return applyMaxHealthRatio(applyHealingMultiplier(input.amount, affection), input, affection);
}

/**
 * Whether no affection touches the health change: it changes nothing, or comes from the class, a respawn or the
 * affection itself
 * @param input
 */
function escapesAffections(input: AffectionHealthChangeInput): boolean {
	return input.amount === 0 || HEALTH_CHANGES_IGNORING_AFFECTIONS.has(input.reason);
}

/**
 * The health change once the affection of the player applied to it: fragile players lose more, sick players heal less,
 * injured players do not heal past a share of their max health
 * @param input
 */
export function applyAffectionToHealthChange(input: AffectionHealthChangeInput): AffectionHealthChange {
	const affection = input.affection;
	if (!affection || escapesAffections(input)) {
		return { amount: input.amount };
	}
	const amount = applyAffectionToAmount(input, affection);

	// Compare actual gains, not overheal. The requested amount still drives mission progress.
	const missing = input.maxHealth - input.health;
	const nominal = Math.min(input.amount, missing);
	const affected = Math.min(amount, missing);
	if (affected === nominal) {
		return { amount };
	}
	return {
		amount,
		share: {
			affectionId: affection.id,
			nominal,
			affected
		}
	};
}

/** Only attribute HP actually lost beyond the base hit, even if the hit caused a KO. */
export function extraDamageOf({
	applied, share
}: HealthChange): ExtraDamage | undefined {
	if (!share || share.nominal >= 0) {
		return undefined;
	}
	const amount = share.nominal - applied;
	return amount > 0
		? {
			affectionId: share.affectionId, amount
		}
		: undefined;
}

export type SpreadHealthLossInput = {

	// Health lost over the whole duration of the affection
	totalLoss: number;

	// Health already lost to it
	alreadyLost: number;

	// Elapsed share of the duration
	elapsedRatio: number;

	// Current health of the player: the loss never brings it below the minimum
	health: number;
};

/**
 * Share of the spread health loss of an affection due now
 * @param input
 * @returns the health to lose now, and the total counted as lost once it is applied
 */
export function computeSpreadHealthLoss(input: SpreadHealthLossInput): {
	loss: number;
	totalLost: number;
} {
	const due = Math.floor(input.totalLoss * Math.min(Math.max(input.elapsedRatio, 0), 1));
	if (due <= input.alreadyLost) {
		return {
			loss: 0,
			totalLost: input.alreadyLost
		};
	}
	return {
		loss: Math.max(Math.min(due - input.alreadyLost, input.health - AlterationConstants.SPREAD_HEALTH_LOSS_MIN_HEALTH), 0),
		totalLost: due
	};
}
