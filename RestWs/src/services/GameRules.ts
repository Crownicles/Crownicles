import {
	CuredAffection, EnchantmentRules, GameRules
} from "../../../WsPackets/src/objects/GameRules";
import {
	AlterationConstants, COOKED_REMEDIES, CookedRemedy
} from "../../../Lib/src/constants/AlterationConstants";
import { RespawnConstants } from "../../../Lib/src/constants/RespawnConstants";
import { Effect } from "../../../Lib/src/types/Effect";
import { TextRule as WireTextRule } from "../../../WsPackets/src/objects/TextRules";
import {
	TextRule, TextRuleConstants
} from "../../../Lib/src/constants/TextRuleConstants";
import { GuildConstants } from "../../../Lib/src/constants/GuildConstants";
import { GuildCreateConstants } from "../../../Lib/src/constants/GuildCreateConstants";
import { GuildRecruitmentConstants } from "../../../Lib/src/constants/GuildRecruitmentConstants";
import { ClassConstants } from "../../../Lib/src/constants/ClassConstants";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { ONBOARDING_TRIALS } from "../../../Lib/src/constants/OnboardingConstants";
import { PetConstants } from "../../../Lib/src/constants/PetConstants";
import { PetSellConstants } from "../../../Lib/src/constants/PetSellConstants";
import { PVEConstants } from "../../../Lib/src/constants/PVEConstants";
import { PlayersConstants } from "../../../Lib/src/constants/PlayersConstants";
import { HomeConstants } from "../../../Lib/src/constants/HomeConstants";
import { GardenConstants } from "../../../Lib/src/constants/GardenConstants";
import { TimeConstants } from "../../../Lib/src/constants/TimeConstants";
import { KingChallengeConstants } from "../../../Lib/src/constants/KingChallengeConstants";
import { TokensConstants } from "../../../Lib/src/constants/TokensConstants";
import { EnchantmentConstants } from "../../../Lib/src/constants/EnchantmentConstants";
import { ItemEnchantment } from "../../../Lib/src/types/ItemEnchantment";
import {
	PLAYER_SEARCH_PURPOSES, PlayerSearchConstants
} from "../../../Lib/src/constants/PlayerSearchConstants";
import { SailConstants } from "../../../Lib/src/constants/SailConstants";
import { RoyalBlacksmithConstants } from "../../../Lib/src/constants/BlacksmithConstants";

function toWireTextRule(rule: TextRule): WireTextRule {
	return {
		min: rule.lengthRange.MIN,
		max: rule.lengthRange.MAX,
		allowedCharacters: rule.allowedCharacters,
		forbiddenPatterns: rule.forbiddenPatterns.map(forbidden => ({ ...forbidden }))
	};
}

const PERCENTAGE_SCALE = 100;

/** Rounds to one decimal. */
const DECIMAL_PRECISION = 10;

function curedAffections(remedy: CookedRemedy): CuredAffection[] {
	return Effect.getAffectionsCuredBy(remedy).map(affection => {
		const remaining = affection.partialCureOf(remedy);
		return {
			affectionId: affection.id, ...remaining ? { remainingAffectionId: remaining.id } : {}
		};
	});
}

/** How much a multiplier changes a value, in percent with one decimal at most: 1.2 and 0.8 are both 20. */
function percentageChange(multiplier: number): number {
	return Math.round(Math.abs(multiplier - 1) * PERCENTAGE_SCALE * DECIMAL_PRECISION) / DECIMAL_PRECISION;
}

function buildEnchantmentRules(): EnchantmentRules {
	return {
		attackPercent: percentageChange(Math.max(...EnchantmentConstants.ALL_ATTACK_MULTIPLIER)),
		targetedAttackPercent: percentageChange(Math.max(...EnchantmentConstants.PVP_ATTACK_MULTIPLIER, ...EnchantmentConstants.PVE_ATTACK_MULTIPLIER)),

		// The defense divides the damage taken
		damageTakenPercent: percentageChange(1 / Math.max(...EnchantmentConstants.DEFENSE_MULTIPLIER)),
		speedPercent: percentageChange(Math.max(...EnchantmentConstants.SPEED_MULTIPLIER)),
		energyPercent: percentageChange(Math.max(...EnchantmentConstants.MAX_ENERGY_MULTIPLIER)),
		baseBreath: ItemEnchantment.BASE_BREATH_2.level * EnchantmentConstants.BASE_BREATH_BONUS,
		maxBreath: EnchantmentConstants.MAX_BREATH_BONUS,
		alterationDamagePercent: percentageChange(Math.max(
			EnchantmentConstants.BURNED_DAMAGE_BONUS_MULTIPLIER,
			EnchantmentConstants.FROZEN_DAMAGE_BONUS_MULTIPLIER,
			EnchantmentConstants.POISONED_DAMAGE_BONUS_MULTIPLIER
		)),
		alterationResistancePercent: percentageChange(EnchantmentConstants.DOT_ENCHANT_RESISTANCE_MULTIPLIER)
	};
}

/** Core's values the app reads instead of keeping its own copy. */
export function buildGameRules(): GameRules {
	return {
		textRules: {
			guildName: toWireTextRule(TextRuleConstants.GUILD_NAME),
			guildDescription: toWireTextRule(TextRuleConstants.GUILD_DESCRIPTION),
			petNickname: toWireTextRule(TextRuleConstants.PET_NICKNAME)
		},
		guild: {
			creationPrice: GuildCreateConstants.PRICE,
			maxMembers: GuildConstants.MAX_GUILD_MEMBERS,
			recruitmentMinScoreSteps: [...GuildRecruitmentConstants.MIN_SCORE_STEPS]
		},
		journeyLevels: {
			classes: ClassConstants.REQUIRED_LEVEL,
			fights: FightConstants.REQUIRED_LEVEL,
			guild: GuildConstants.REQUIRED_LEVEL
		},
		fight: {
			minimalEnergyRatio: PVEConstants.MINIMAL_ENERGY_RATIO,
			energyRegeneration: {
				minutes: FightConstants.POINTS_REGEN_MINUTES, amount: FightConstants.POINTS_REGEN_AMOUNT
			}
		},
		breathlessAttack: {
			failurePercent: Math.round(FightConstants.OUT_OF_BREATH_FAILURE_PROBABILITY * PERCENTAGE_SCALE)
		},
		pet: {
			sellPrice: {
				min: PetSellConstants.SELL_PRICE.MIN,
				max: PetSellConstants.SELL_PRICE.MAX
			},
			tamedLoveThreshold: PetConstants.TAMED_LOVE_THRESHOLD
		},
		playerSearch: {
			minLength: PlayerSearchConstants.MIN_LENGTH, purposes: Object.values(PLAYER_SEARCH_PURPOSES)
		},
		friendlyFight: {
			levelCap: FightConstants.FRIENDLY_FIGHT_LEVEL_CAP
		},
		cooldownHours: {
			innMeal: PlayersConstants.MEAL_COOLDOWN / TimeConstants.MS_TIME.HOUR,
			innRoom: HomeConstants.BED_COOLDOWN_MS / TimeConstants.MS_TIME.HOUR,
			gardenWatering: GardenConstants.WATERING_COOLDOWN_MS / TimeConstants.MS_TIME.HOUR,

			// The same for every tier: the longest, were it to change for some of them
			classChange: Math.max(...ClassConstants.TIME_BEFORE_CHANGE_CLASS) / TimeConstants.S_TIME.HOUR
		},
		apartment: {
			dailyRent: HomeConstants.DAILY_RENT,
			minRentToClaim: HomeConstants.MIN_RENT_TO_CLAIM,
			bedLevelCap: HomeConstants.APARTMENT_BED_LEVEL_CAP
		},
		onboardingTrials: ONBOARDING_TRIALS.map(trial => ({
			id: trial.id,
			missions: [...trial.missions]
		})),
		kingChallenge: {
			tierRewards: KingChallengeConstants.REWARDS.map(reward => ({ ...reward })),
			tokenCap: TokensConstants.MAX
		},
		sailMaterialQuantity: SailConstants.MATERIAL_QUANTITY,
		respawn: { repairBillMemoryBigEvents: RespawnConstants.REPAIR_BILL_MEMORY_BIG_EVENTS },
		affections: {
			healthCapPercent: AlterationConstants.INJURED_MAX_HEALTH_RATIO * PERCENTAGE_SCALE,
			lingeringLossMinHealth: AlterationConstants.SPREAD_HEALTH_LOSS_MIN_HEALTH,
			healthPotionMinutesPerPoint: AlterationConstants.HEALTH_POTION_MINUTES_PER_POWER,
			cookedRemedies: Object.fromEntries(Object.values(COOKED_REMEDIES).map(remedy => [remedy, curedAffections(remedy)]))
		},
		enchantments: buildEnchantmentRules(),
		royalBlacksmithItemLevel: RoyalBlacksmithConstants.TARGET_LEVEL
	};
}
