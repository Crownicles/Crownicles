import Player from "../../core/database/game/models/Player";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { OutcomeRandomItem } from "./PossibilityOutcome";
import { tellFallenAffection } from "../../core/alterations/AffectionSheet";
import { memorizeLethalAlterationUnderLock } from "../../core/death/LethalAlteration";
import { TravelTime } from "../../core/maps/TravelTime";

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
export type OutcomeFightConsequencesResult = {
	money: number;
	health: number;
	experience: number;
	effect?: {
		name: string;
		time: number;
	};
};

async function applyFightMoneyUnderLock(money: number | undefined, player: Locked<Player>, response: CrowniclesPacket[]): Promise<number> {
	if (!money) {
		return 0;
	}
	const parameters = {
		response,
		amount: money,
		reason: NumberChangeReason.BIG_EVENT
	};
	await player.addMoney(parameters);
	return parameters.amount;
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

async function applyFightHealthUnderLock(health: number | undefined, player: Locked<Player>, response: CrowniclesPacket[]): Promise<number> {
	if (!health) {
		return 0;
	}
	const healthParameters = {
		amount: health,
		response,
		reason: NumberChangeReason.BIG_EVENT
	};
	await player.addHealth(healthParameters);
	return healthParameters.amount;
}

/**
 * Apply the alteration of the fight. The alteration of a fight that killed the player is kept for /respawn instead:
 * applied over the death, it would erase it
 */
async function applyFightEffectUnderLock(
	consequences: OutcomeFightConsequences,
	player: Locked<Player>,
	response: CrowniclesPacket[]
): Promise<OutcomeFightConsequencesResult["effect"]> {
	if (!consequences.effect) {
		return undefined;
	}
	const alteration = {
		effect: Effect.getById(consequences.effect) ?? Effect.NO_EFFECT,
		lostTime: consequences.lostTime ?? 0
	};
	if (player.isDead()) {
		await memorizeLethalAlterationUnderLock(player, alteration);
	}
	else {
		await player.setLastReportWithEffect(alteration.lostTime, alteration.effect, NumberChangeReason.BIG_EVENT);
		await tellFallenAffection(player, alteration.effect, response);
	}
	return {
		name: alteration.effect.id,
		time: alteration.effect.isAffection() ? alteration.effect.timeMinutes : TravelTime.getEffectDuration(alteration.effect, alteration.lostTime)
	};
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
		money: await applyFightMoneyUnderLock(consequences?.money, player, response),
		experience: await applyFightExperienceUnderLock(consequences?.experience, player, response),
		health: await applyFightHealthUnderLock(consequences?.health, player, response),
		effect: consequences ? await applyFightEffectUnderLock(consequences, player, response) : undefined
	};
}
