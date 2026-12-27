import { PLAYER_SEARCH_PURPOSES } from "ws-packets/src/objects/PlayerSearch";
import type { GameRules } from "ws-packets/src/objects/GameRules";
import {
	type TextRule, TEXT_ISSUES
} from "ws-packets/src/objects/TextRules";
import {
	ONBOARDING_MISSION_IDS, ONBOARDING_TRIAL_IDS
} from "ws-packets/src/objects/Onboarding";

const ACCENTS = "ÇçÜüÉéÂâÄäÀàÊêËëÈèÏïÎîÔôÖöÛû";
const PUNCTUATION = "!,'.:()\\-";

function nameRule(min: number, max: number): TextRule {
	return {
		min,
		max,
		allowedCharacters: `A-Za-z0-9 ${ACCENTS}${PUNCTUATION}`,
		forbiddenPatterns: [
			{
				issue: TEXT_ISSUES.DOUBLE_PUNCTUATION, pattern: `[${PUNCTUATION}]{2}`
			},
			{
				issue: TEXT_ISSUES.DOUBLE_SPACE, pattern: " {2}"
			},
			{
				issue: TEXT_ISSUES.DIGITS_ONLY, pattern: "^[0-9 ]+$"
			},
			{
				issue: TEXT_ISSUES.TRIPLE_ACCENT, pattern: `[${ACCENTS}]{3}`
			}
		]
	};
}

/** Rules as a server would send them; screens under test read these instead of the downloaded bundle. */
export const fakeGameRules: GameRules = {
	textRules: {
		guildName: nameRule(2, 15), guildDescription: nameRule(2, 140), petNickname: nameRule(3, 16)
	},
	guild: {
		creationPrice: 5000,
		maxMembers: 6,
		recruitmentMinScoreSteps: [
			0,
			500,
			1_000,
			2_500,
			5_000
		]
	},
	journeyLevels: {
		classes: 4, fights: 8, guild: 10
	},
	fight: {
		minimalEnergyRatio: 0.8,
		energyRegeneration: {
			minutes: 7, amount: 130
		}
	},
	breathlessAttack: { failurePercent: 80 },
	pet: {
		sellPrice: {
			min: 100, max: 50_000
		},
		tamedLoveThreshold: 20
	},
	playerSearch: {
		minLength: 2, purposes: Object.values(PLAYER_SEARCH_PURPOSES)
	},
	friendlyFight: { levelCap: 100 },
	sailMaterialQuantity: 2,
	cooldownHours: {
		classChange: 168,
		innMeal: 12,
		innRoom: 24,
		gardenWatering: 12
	},
	apartment: {
		dailyRent: 212, minRentToClaim: 100, bedLevelCap: 4
	},
	onboardingTrials: [
		{
			id: ONBOARDING_TRIAL_IDS.AUDIENCE,
			missions: [
				ONBOARDING_MISSION_IDS.COMMAND_MISSION,
				ONBOARDING_MISSION_IDS.SPEND_TOKENS,
				ONBOARDING_MISSION_IDS.EARN_MONEY
			]
		},
		{
			id: ONBOARDING_TRIAL_IDS.ROAD,
			missions: [
				ONBOARDING_MISSION_IDS.FIND_OR_BUY_ITEM,
				ONBOARDING_MISSION_IDS.DRINK_POTION,
				ONBOARDING_MISSION_IDS.COMMAND_MAP,
				ONBOARDING_MISSION_IDS.COMMAND_HELP,
				ONBOARDING_MISSION_IDS.VISIT_CITY_NPC
			]
		},
		{
			id: ONBOARDING_TRIAL_IDS.PATH, missions: [ONBOARDING_MISSION_IDS.CHOOSE_CLASS]
		}
	],
	kingChallenge: {
		tierRewards: [
			{
				money: 750, tokens: 2, gems: 0
			},
			{
				money: 1_250, tokens: 2, gems: 0
			},
			{
				money: 1_750, tokens: 3, gems: 1
			},
			{
				money: 10_000, tokens: 8, gems: 3
			}
		],
		tokenCap: 20
	},
	affections: {
		healthCapPercent: 70,
		lingeringLossMinHealth: 10,
		healthPotionMinutesPerPoint: 3,
		cookedRemedies: {
			hotSoup: [
				{ affectionId: "hypothermia" },
				{
					affectionId: "feverish", remainingAffectionId: "sick"
				}
			]
		}
	},
	respawn: { repairBillMemoryBigEvents: 5 },
	enchantments: {
		attackPercent: 10,
		targetedAttackPercent: 12,
		damageTakenPercent: 8.3,
		speedPercent: 20,
		energyPercent: 9,
		baseBreath: 2,
		maxBreath: 3,
		alterationDamagePercent: 20,
		alterationResistancePercent: 25
	},
	royalBlacksmithItemLevel: 5
};
