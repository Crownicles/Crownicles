import { MessageQuota } from "./MessageQuota";
import { PlayerSearchLimits } from "../constants/PlayerSearchLimits";

type Searcher = {
	quota: MessageQuota; forget: NodeJS.Timeout;
};

/** Kept by account rather than by connection, so reconnecting gives no new reserve. */
const searchers = new Map<string, Searcher>();

/**
 * Whether a player may search again: enough to type a name, not to collect those of the whole game
 * @param keycloakId
 */
export function acceptsPlayerSearch(keycloakId: string): boolean {
	const known = searchers.get(keycloakId);
	clearTimeout(known?.forget);
	const quota = known?.quota ?? new MessageQuota(PlayerSearchLimits.RESERVE, PlayerSearchLimits.PER_SECOND);
	const forget = setTimeout(() => searchers.delete(keycloakId), PlayerSearchLimits.FORGET_AFTER);
	forget.unref();
	searchers.set(keycloakId, {
		quota, forget
	});
	return quota.accepts(Date.now());
}
