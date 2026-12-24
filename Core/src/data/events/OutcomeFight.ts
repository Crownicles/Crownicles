import Player from "../../core/database/game/models/Player";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	creditMoneyUnderLock, MoneyReward
} from "../../core/blessings/MoneyReward";
import {
	applyOutcomeHealthUnderLock, OutcomeHealthResult, OutcomeRandomItem
} from "./PossibilityOutcome";
import { varyOutcomeAmount } from "./OutcomeVariation";
import {
	applyOutcomeEffectUnderLock, OutcomeEffectResult
} from "./OutcomeEffect";

/**
 * Consequences of the fight of an outcome, applied once it is won or lost
 */
export type OutcomeFightConsequences = {
	money?: number;
	health?: number;
	experience?: number;
	effect?: string;
	lostTime?: number;
	randomItem?: OutcomeRandomItem;
};

/**
 * Fight an outcome triggers against a monster of a fixed level
 */
export type OutcomeFight = {

	/**
	 * Id of the monster, in Core/resources/monsters
	 */
	monster: string;

	level: number;

	/**
	 * Consequences when the player wins (a draw counts as a win: the opponent gives up)
	 */
	won?: OutcomeFightConsequences;

	lost?: OutcomeFightConsequences;
};

/**
 * Values shown to the player after the fight
 */
export type OutcomeFightConsequencesResult = OutcomeEffectResult & OutcomeHealthResult & MoneyReward & {
	experience: number;
};

async function applyFightMoneyUnderLock(money: number | undefined, player: Locked<Player>, response: CrowniclesPacket[]): Promise<MoneyReward> {
	if (!money) {
		return { money: 0 };
	}
	return await creditMoneyUnderLock(player, {
		response,
		amount: varyOutcomeAmount(money),
		reason: NumberChangeReason.BIG_EVENT
	});
}

async function applyFightExperienceUnderLock(experience: number | undefined, player: Locked<Player>, response: CrowniclesPacket[]): Promise<number> {
	if (!experience) {
		return 0;
	}
	await player.addExperience({
		amount: experience,
		reason: NumberChangeReason.BIG_EVENT,
		response
	});
	return experience;
}

/**
 * Apply the consequences of a won or lost outcome fight, except its random item which is given once the result is shown
 * @param consequences - What the player wins or loses, nothing when undefined
 * @param player - The locked player
 * @param response
 */
export async function applyOutcomeFightConsequencesUnderLock(
	consequences: OutcomeFightConsequences | undefined,
	player: Locked<Player>,
	response: CrowniclesPacket[]
): Promise<OutcomeFightConsequencesResult> {
	return {
		...await applyFightMoneyUnderLock(consequences?.money, player, response),
		experience: await applyFightExperienceUnderLock(consequences?.experience, player, response),
		...await applyOutcomeHealthUnderLock(consequences?.health, player, response),
		...consequences?.effect ? await applyOutcomeEffectUnderLock(consequences, player, response) : {}
	};
}
