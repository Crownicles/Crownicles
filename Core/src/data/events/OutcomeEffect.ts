import Player from "../../core/database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { Effect } from "../../../../Lib/src/types/Effect";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandReportBigEventResultRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	buildAffectionNotice, snapshotAffection
} from "../../core/alterations/AffectionSheet";
import { memorizeLethalAlterationUnderLock } from "../../core/death/LethalAlteration";
import type { PossibilityOutcome } from "./PossibilityOutcome";

export type OutcomeEffectResult = Pick<CommandReportBigEventResultRes, "effect" | "affectionNotice">;

/**
 * Apply an affection and the time its outcome also makes the player lose: the affection takes its slot, the lost time
 * the one of the activities. An affection that changes nothing is not told: a feast for a wounded player, a hunger on a
 * full stomach
 */
async function applyOutcomeAffectionUnderLock(affection: Effect, lostTime: number, player: Locked<Player>, response: CrowniclesPacket[]): Promise<OutcomeEffectResult> {
	const previous = snapshotAffection(player);
	if (lostTime > 0) {
		await player.setLastReportWithEffect(lostTime, Effect.OCCUPIED, NumberChangeReason.BIG_EVENT, response);
	}
	await player.setLastReportWithEffect(0, affection, NumberChangeReason.BIG_EVENT, response);
	const affectionNotice = await buildAffectionNotice(player, affection, previous);
	const mayChangeNothing = affection.isBeneficial || player.getAffection()?.isBeneficial;
	if (affectionNotice || !mayChangeNothing) {
		return {
			...affectionNotice ? { affectionNotice } : {},
			effect: {
				time: affection.timeMinutes,
				name: affection.id
			}
		};
	}
	return lostTime > 0
		? {
			effect: {
				time: lostTime,
				name: Effect.OCCUPIED.id
			}
		}
		: {};
}

/**
 * Apply the alteration of the outcome and its lost time. The alteration of the outcome that killed the player is kept
 * for /respawn instead: applied over the death, it would erase it
 */
export async function applyOutcomeEffectUnderLock(outcome: Pick<PossibilityOutcome, "effect" | "lostTime">, player: Locked<Player>, response: CrowniclesPacket[]): Promise<OutcomeEffectResult> {
	const alteration = {
		effect: Effect.getById(outcome.effect ?? Effect.NO_EFFECT.id) ?? Effect.NO_EFFECT,
		lostTime: outcome.lostTime ?? 0
	};
	if (player.isDead()) {
		await memorizeLethalAlterationUnderLock(player, alteration);
		return {};
	}
	if (alteration.effect.isAffection()) {
		return await applyOutcomeAffectionUnderLock(alteration.effect, alteration.lostTime, player, response);
	}
	await player.setLastReportWithEffect(alteration.lostTime, alteration.effect, NumberChangeReason.BIG_EVENT, response);
	if (!outcome.effect) {
		return {};
	}
	return {
		effect: {
			time: player.effectDuration,
			name: alteration.effect.id
		}
	};
}
