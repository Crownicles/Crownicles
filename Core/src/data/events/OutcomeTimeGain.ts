import { BigEventDataController } from "../BigEvent";

/**
 * A big event outcome, as the player got it
 */
export type OutcomeReference = {
	eventId: number;
	possibilityId: string;
	outcomeId: string;
};

const KEY_SEPARATOR = ".";

/**
 * Key of the outcome kept on the player (`Player.pendingTimeGain`) until the first report of the trip it started
 * @param reference
 */
export function buildPendingTimeGainKey(reference: OutcomeReference): string {
	return [
		reference.eventId,
		reference.possibilityId,
		reference.outcomeId
	].join(KEY_SEPARATOR);
}

/**
 * The outcome a pending time gain key refers to, or null when the key is malformed
 * @param key
 */
export function parsePendingTimeGainKey(key: string): OutcomeReference | null {
	const [
		eventId,
		possibilityId,
		outcomeId,
		...rest
	] = key.split(KEY_SEPARATOR);
	if (rest.length > 0 || !(/^\d+$/u).test(eventId)) {
		return null;
	}
	if (!possibilityId || !outcomeId) {
		return null;
	}
	return {
		eventId: parseInt(eventId, 10),
		possibilityId,
		outcomeId
	};
}

/**
 * Minutes the outcome gains on the trip it starts: 0 when the event no longer has the outcome, or when the outcome gains nothing
 * @param reference
 */
export function getOutcomeTimeGain(reference: OutcomeReference): number {
	return BigEventDataController.instance.getById(reference.eventId)
		?.getOutcome(reference.possibilityId, reference.outcomeId)
		?.timeGain ?? 0;
}
