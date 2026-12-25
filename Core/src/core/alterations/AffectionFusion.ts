import { Effect } from "../../../../Lib/src/types/Effect";
import {
	asMilliseconds, asMinutes, Millisecond, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import {
	ALTERATION_REMEDIES, AlterationConstants
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	AffectionFusion, findAffectionFusion, FUSION_DURATIONS
} from "../../../../Lib/src/constants/AffectionFusionConstants";

/**
 * An affection with the time it still has to last
 */
export type TimedAffection = {
	affection: Effect;
	duration: Millisecond;

	// The fusions whose effects the affection kept when it replaced them, the most recent first
	inheritedFrom: readonly Effect[];
};

/**
 * What the affection slot holds once a second affection arrived
 */
export type AffectionArrival = TimedAffection & {

	// Whether the affection already in the slot stays (its start and its spread health loss go on)
	keepsCurrent: boolean;
};

/**
 * The longest of the two affections, extended by half of the other one: never shorter than either of them
 */
function fusedDuration(current: TimedAffection, incoming: TimedAffection): Millisecond {
	const longest = Math.max(current.duration, incoming.duration);
	const other = Math.min(current.duration, incoming.duration);
	return asMilliseconds(Math.round(longest + other * AlterationConstants.SECOND_AFFECTION_EXTENSION_RATIO));
}

/**
 * The fusions the result keeps the effects of: the fusions it replaces, with what they kept themselves. A result
 * relieving the player on purpose keeps nothing
 */
function inheritanceOf(fusion: AffectionFusion, sides: readonly TimedAffection[]): Effect[] {
	if (fusion.relief) {
		return [];
	}
	return sides
		.filter(side => side.affection.isFusion)
		.flatMap(side => [side.affection, ...side.inheritedFrom]);
}

/**
 * The result of two affections combining: it starts now
 */
function combine(fusion: AffectionFusion, current: TimedAffection, incoming: TimedAffection): AffectionArrival {
	return {
		affection: fusion.result,
		duration: fusion.duration === FUSION_DURATIONS.RESULT
			? minutesToMilliseconds(asMinutes(fusion.result.timeMinutes))
			: fusedDuration(current, incoming),
		keepsCurrent: false,
		inheritedFrom: inheritanceOf(fusion, [current, incoming])
	};
}

/**
 * The affection staying when the two do not combine: a fusion never gets a third floor, so it stays (the current
 * one when both are fusions); otherwise the longest stays, the current one when both last as long
 */
function stayingAffection(current: TimedAffection, incoming: TimedAffection): TimedAffection {
	if (current.affection.isFusion) {
		return current;
	}
	if (incoming.affection.isFusion) {
		return incoming;
	}
	return current.duration >= incoming.duration ? current : incoming;
}

/**
 * The current affection staying, prolonged by half of an affection coming from a choice of the player (waking up,
 * setting off): a choice never cures, even when its own affection would last longer
 */
function prolongCurrent(current: TimedAffection, incoming: TimedAffection): AffectionArrival {
	return {
		...current,
		duration: asMilliseconds(Math.round(current.duration + incoming.duration * AlterationConstants.SECOND_AFFECTION_EXTENSION_RATIO)),
		keepsCurrent: true
	};
}

/**
 * Whether the first affection is a full stomach and the second one nothing more than a hunger, which a meal cures wholly
 */
function satisfiesHunger(fullStomach: Effect, hunger: Effect): boolean {
	return Boolean(fullStomach.effects.preventsHunger && hunger.effects.hungry)
		&& hunger.isCuredBy(ALTERATION_REMEDIES.MEAL)
		&& hunger.partialCureOf(ALTERATION_REMEDIES.MEAL) === null;
}

/**
 * What two affections give when at least one of them does the player good, null when both are harmful. A harmful affection
 * always takes the slot without being prolonged, except the hunger a full stomach satisfies; the longest of two
 * beneficial affections stays
 */
function resolveBeneficialArrival(current: TimedAffection, incoming: TimedAffection): AffectionArrival | null {
	const keptCurrent = {
		...current,
		keepsCurrent: true
	};
	const takenByIncoming = {
		...incoming,
		keepsCurrent: false
	};
	if (incoming.affection.isBeneficial && current.affection.isBeneficial) {
		return incoming.duration > current.duration ? takenByIncoming : keptCurrent;
	}
	if (incoming.affection.isBeneficial) {
		return satisfiesHunger(incoming.affection, current.affection) ? takenByIncoming : keptCurrent;
	}
	if (current.affection.isBeneficial) {
		return satisfiesHunger(current.affection, incoming.affection) ? keptCurrent : takenByIncoming;
	}
	return null;
}

/**
 * Resolve the arrival of a second affection on a player who already has one. A beneficial affection yields to a harmful one. Two affections listed together in the
 * table of the fusions give their result; an affection coming from a choice of the player prolongs the current one;
 * otherwise one of them stays, extended by half of the other one. This is the single place deciding what two
 * affections give
 * @param current - The affection of the player, with its remaining time and its inherited fusions
 * @param incoming - The affection arriving, with its full duration
 */
export function resolveAffectionArrival(current: TimedAffection, incoming: TimedAffection): AffectionArrival {
	const beneficialArrival = resolveBeneficialArrival(current, incoming);
	if (beneficialArrival) {
		return beneficialArrival;
	}
	const fusion = findAffectionFusion(current.affection, incoming.affection);
	if (fusion) {
		return combine(fusion, current, incoming);
	}
	if (incoming.affection.yieldsToCurrentAffection) {
		return prolongCurrent(current, incoming);
	}
	const staying = stayingAffection(current, incoming);
	return {
		affection: staying.affection,
		duration: fusedDuration(current, incoming),
		keepsCurrent: staying === current,
		inheritedFrom: staying.inheritedFrom
	};
}
