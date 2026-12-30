/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { TokensConstants } from "../../../../Lib/src/constants/TokensConstants";

/**
 * Tokens given to a player whose level is too low for a talisman, within the tokens they can still hold
 */
export function getConsolationTokens(player: Player): number {
	return Math.min(ExpeditionConstants.TALISMAN_EVENT.LEVEL_TOO_LOW_TOKEN_COMPENSATION, Math.max(0, TokensConstants.MAX - player.tokens));
}

/**
 * Give the consolation tokens of a player whose level is too low for a talisman
 * @returns The tokens given
 */
export async function giveConsolationTokensUnderLock(player: Locked<Player>, response: CrowniclesPacket[]): Promise<number> {
	const amount = getConsolationTokens(player);
	if (amount > 0) {
		await player.addTokens({
			amount, response, reason: NumberChangeReason.SMALL_EVENT
		});
	}
	return amount;
}
