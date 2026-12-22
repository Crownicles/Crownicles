import { Fighter } from "../../../fighter/Fighter";
import {
	attackInfo, FightActionController, statsInfo
} from "../../FightActionController";
import { FightAlterations } from "../../FightAlterations";
import {
	FightActionDataController, FightActionFunc
} from "../../../../../data/FightAction";
import { simpleDamageFightAction } from "../../templates/SimpleDamageFightActionTemplate";
import { FightConstants } from "../../../../../../../Lib/src/constants/FightConstants";
import { FightStatBuffed } from "../../../../../../../Lib/src/types/FightActionResult";
import { FightStatModifierOperation } from "../../../../../../../Lib/src/types/FightStatModifierOperation";
import { RandomUtils } from "../../../../../../../Lib/src/utils/RandomUtils";

const BLEEDING_TARGET_MULTIPLIER = 1.25;

/**
 * Share of the damages left when the opponent did something else than what was studied: the strike only grazes it
 */
const SURPRISED_MULTIPLIER = 0.2;

/**
 * Share of its energy under which the fighter loses its calm: it studies its opponent again right after half of its
 * strikes, but lowers its guard further when it is surprised
 */
const LOST_CALM_ENERGY_RATIO = 0.5;

const FRANTIC_STUDY_PROBABILITY = 0.5;

const GUARD_MULTIPLIERS = {
	CALM: 0.85,
	LOST_CALM: 0.75
} as const;

/**
 * Actions that are not a choice of the opponent: it could not do anything else, so it surprises nobody
 */
const HELPLESS_ACTIONS: readonly string[] = [
	FightConstants.FIGHT_ACTIONS.PLAYER.NONE,
	FightConstants.FIGHT_ACTIONS.ALTERATION.OUT_OF_BREATH
];

/**
 * Whether the opponent answered the study with the very action that was studied, or could not answer it
 */
function isAnswerExpected(receiver: Fighter): boolean {
	const answer = receiver.fightActionsHistory.at(-1);
	const studied = receiver.fightActionsHistory.at(-2);
	return answer === undefined || answer.id === studied?.id || HELPLESS_ACTIONS.includes(answer.id);
}

function hasLostCalm(sender: Fighter): boolean {
	return sender.getEnergy() < sender.getMaxEnergy() * LOST_CALM_ENERGY_RATIO;
}

function getDamageMultiplier(receiver: Fighter, isExpected: boolean): number {
	const bleedingMultiplier = receiver.alteration?.id === FightAlterations.BLEEDING ? BLEEDING_TARGET_MULTIPLIER : 1;
	return isExpected ? bleedingMultiplier : SURPRISED_MULTIPLIER * bleedingMultiplier;
}

/**
 * A fighter who lost its calm may study its opponent again without waiting
 */
function prepareFranticStudy(sender: Fighter): void {
	if (hasLostCalm(sender) && RandomUtils.crowniclesRandom.bool(FRANTIC_STUDY_PROBABILITY)) {
		sender.nextFightAction = FightActionDataController.instance.getById(FightConstants.FIGHT_ACTIONS.MONSTER.FRANTIC_STUDY) ?? null;
	}
}

/**
 * Strike prepared by a study of the opponent: devastating when the opponent repeats itself, even more so when it bleeds.
 * An opponent who changes its action is only grazed, and the fighter lowers its guard for the rest of the fight
 */
const use: FightActionFunc = (sender, receiver, fightAction) => {
	const isExpected = isAnswerExpected(receiver);
	const result = simpleDamageFightAction(
		{
			sender,
			receiver
		},
		{
			critical: 0,
			failure: 0
		},
		{
			attackInfo: getAttackInfo(),
			statsInfo: getStatsInfo(sender, receiver)
		}
	);

	// Not given to the template: its multiplier stands for summoned allies, and is displayed as such
	result.damages = Math.round((result.damages ?? 0) * getDamageMultiplier(receiver, isExpected));
	prepareFranticStudy(sender);
	if (isExpected) {
		return {
			...result,
			customMessage: true
		};
	}
	FightActionController.applyBuff(result, {
		selfTarget: true,
		stat: FightStatBuffed.DEFENSE,
		operator: FightStatModifierOperation.MULTIPLIER,
		value: hasLostCalm(sender) ? GUARD_MULTIPLIERS.LOST_CALM : GUARD_MULTIPLIERS.CALM
	}, sender, fightAction);
	return {
		...result,
		customMessageFail: true
	};
};

export default use;

function getAttackInfo(): attackInfo {
	return {
		minDamage: 120,
		averageDamage: 280,
		maxDamage: 420
	};
}

function getStatsInfo(sender: Fighter, receiver: Fighter): statsInfo {
	return {
		attackerStats: [
			sender.getAttack(),
			sender.getSpeed()
		],
		defenderStats: [
			receiver.getDefense(),
			receiver.getSpeed()
		],
		statsEffect: [
			0.7,
			0.3
		]
	};
}
