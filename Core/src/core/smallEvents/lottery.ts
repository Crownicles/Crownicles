/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import {
	SmallEventDataController, SmallEventFuncs
} from "../../data/SmallEvent";
import Player from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import {
	EndCallback, ReactionCollectorInstance, ReactionInfo
} from "../utils/ReactionsCollector";
import { BlockingUtils } from "../utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import {
	ReactionCollectorLottery, ReactionCollectorLotteryHardReaction, ReactionCollectorLotteryMediumReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorLottery";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	SmallEventLotteryLosePacket, SmallEventLotteryNoAnswerPacket, SmallEventLotteryPoorPacket, SmallEventLotteryWinPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventLotteryPacket";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { creditSmallEventMoneyUnderLock } from "../blessings/MoneyReward";
import {
	Guild, Guilds
} from "../database/game/models/Guild";
import { TravelTime } from "../maps/TravelTime";
import { Effect } from "../../../../Lib/src/types/Effect";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { reportExperience } from "../onboarding/OnboardingExperience";
import { hasAffectionFlag } from "../alterations/AffectionFlags";
import { applySmallEventKarmaUnderLock } from "./eventKarma";
import { KarmaConstants } from "../../../../Lib/src/constants/KarmaConstants";

type LotteryProperties = {
	successRate: {
		[lotteryLevel in LotteryLevelKey]: number
	};
	coefficients: {
		[lotteryLevel in LotteryLevelKey]: number
	};
	lostTime: number;
};

const LOTTERY_LEVELS = {
	HARD: "hard",
	MEDIUM: "medium",
	EASY: "easy"
} as const;

type LotteryLevelKey = typeof LOTTERY_LEVELS[keyof typeof LOTTERY_LEVELS];

async function effectIfGoodRisk(levelKey: LotteryLevelKey, player: Player, dataLottery: LotteryProperties): Promise<number> {
	if (levelKey !== LOTTERY_LEVELS.EASY) {
		await TravelTime.applyEffect(player, Effect.OCCUPIED, dataLottery.lostTime, { reason: NumberChangeReason.SMALL_EVENT });
		return dataLottery.lostTime;
	}

	return 0;
}

type WhoToGive = {
	player: Player;
	guild: Guild;
};

type RewardParams = {
	rewardType: LotteryRewardType;
	coefficient: number;
	lostTime: number;
	levelKey: LotteryLevelKey;
};

type LotteryRewardType = typeof SmallEventConstants.LOTTERY.REWARD_TYPES[keyof typeof SmallEventConstants.LOTTERY.REWARD_TYPES];

function pushWinPacket(response: CrowniclesPacket[], reward: {
	amount: number; type: LotteryRewardType; moneyBlessingBonus?: number;
}, lostTime: number, levelKey: LotteryLevelKey): void {
	const {
		amount, type, ...bonus
	} = reward;
	response.push(makePacket(SmallEventLotteryWinPacket, {
		winAmount: amount, lostTime, level: levelKey, winReward: type, ...bonus
	}));
}

async function giveRewardToPlayer(
	response: CrowniclesPacket[],
	{
		player,
		guild
	}: WhoToGive,
	{
		rewardType,
		coefficient,
		lostTime,
		levelKey
	}: RewardParams
): Promise<void> {
	switch (rewardType) {
		case SmallEventConstants.LOTTERY.REWARD_TYPES.XP: {
			const experience = reportExperience(player, SmallEventConstants.LOTTERY.REWARDS.EXPERIENCE * coefficient);
			await player.addExperience({
				amount: experience,
				response,
				reason: NumberChangeReason.SMALL_EVENT
			});
			pushWinPacket(response, {
				amount: experience, type: SmallEventConstants.LOTTERY.REWARD_TYPES.XP
			}, lostTime, levelKey);
			break;
		}
		case SmallEventConstants.LOTTERY.REWARD_TYPES.MONEY:
			pushWinPacket(response, {
				...await creditSmallEventMoneyUnderLock(player, response, SmallEventConstants.LOTTERY.REWARDS.MONEY * coefficient),
				type: SmallEventConstants.LOTTERY.REWARD_TYPES.MONEY
			}, lostTime, levelKey);
			break;
		case SmallEventConstants.LOTTERY.REWARD_TYPES.GUILD_XP:
			await guild.addExperience({
				amount: SmallEventConstants.LOTTERY.REWARDS.GUILD_EXPERIENCE * coefficient, response, reason: NumberChangeReason.SMALL_EVENT
			});
			await guild.save();
			pushWinPacket(response, {
				amount: SmallEventConstants.LOTTERY.REWARDS.GUILD_EXPERIENCE * coefficient, type: SmallEventConstants.LOTTERY.REWARD_TYPES.GUILD_XP
			}, lostTime, levelKey);
			break;
		case SmallEventConstants.LOTTERY.REWARD_TYPES.POINTS: {
			const scoreParameters = {
				amount: SmallEventConstants.LOTTERY.REWARDS.POINTS * coefficient,
				response,
				reason: NumberChangeReason.SMALL_EVENT
			};
			await player.addScore(scoreParameters);
			pushWinPacket(response, {
				amount: scoreParameters.amount, type: SmallEventConstants.LOTTERY.REWARD_TYPES.POINTS
			}, lostTime, levelKey);
			break;
		}
		default:
			throw new Error("lottery reward type not found");
	}
}

async function runLotteryEndCallbackUnderLock(
	player: Locked<Player>,
	reaction: ReactionInfo,
	response: CrowniclesPacket[],
	dataLottery: LotteryProperties
): Promise<void> {
	let levelKey: LotteryLevelKey;

	if (reaction.reaction.type === ReactionCollectorLotteryHardReaction.name) {
		levelKey = LOTTERY_LEVELS.HARD;
	}
	else if (reaction.reaction.type === ReactionCollectorLotteryMediumReaction.name) {
		levelKey = LOTTERY_LEVELS.MEDIUM;
	}
	else {
		levelKey = LOTTERY_LEVELS.EASY;
	}

	if (player.money < SmallEventConstants.LOTTERY.MONEY_MALUS && levelKey === LOTTERY_LEVELS.HARD) {
		const packet = makePacket(SmallEventLotteryPoorPacket, {});
		await applySmallEventKarmaUnderLock(player, response, packet, {
			amount: KarmaConstants.SMALL_EVENT_CHANGES.LOTTERY_BLUFF,
			reason: NumberChangeReason.LOTTERY_SMALL_EVENT
		});
		response.push(packet);
		return;
	}

	let rewardTypes = Object.values(SmallEventConstants.LOTTERY.REWARD_TYPES);
	const guild = await Guilds.ofPlayer(player);
	if (!guild || guild.isAtMaxLevel()) {
		rewardTypes = rewardTypes.filter(r => r !== SmallEventConstants.LOTTERY.REWARD_TYPES.GUILD_XP);
	}

	const lostTime = await effectIfGoodRisk(levelKey, player, dataLottery);

	const rewardType = RandomUtils.crowniclesRandom.pick(rewardTypes)!;

	if (RandomUtils.crowniclesRandom.bool(dataLottery.successRate[levelKey]) && (guild || rewardType !== SmallEventConstants.LOTTERY.REWARD_TYPES.GUILD_XP)) {
		const coefficient = dataLottery.coefficients[levelKey];
		await giveRewardToPlayer(response, {
			player,
			guild: guild!
		}, {
			rewardType,
			coefficient,
			lostTime,
			levelKey
		});

		await player.save();
	}
	else if (levelKey === LOTTERY_LEVELS.HARD && RandomUtils.crowniclesRandom.bool(dataLottery.successRate[levelKey])) {
		await player.addMoney({
			amount: -SmallEventConstants.LOTTERY.MONEY_MALUS,
			response,
			reason: NumberChangeReason.SMALL_EVENT
		});
		await player.save();
		response.push(makePacket(SmallEventLotteryLosePacket, {
			moneyLost: Math.abs(SmallEventConstants.LOTTERY.MONEY_MALUS),
			lostTime,
			level: levelKey
		}));
	}
	else {
		response.push(makePacket(SmallEventLotteryLosePacket, {
			moneyLost: 0,
			lostTime,
			level: levelKey
		}));
	}
}

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,

	executeSmallEvent(player, {
		response, context
	}): void {
		const dataLottery = SmallEventDataController.instance.getById("lottery")!
			.getProperties<LotteryProperties>();

		const collector = new ReactionCollectorLottery(hasAffectionFlag(player, "masksChoices"));

		const endCallback: EndCallback = async (collector, response) => {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.LOTTERY);

			const reaction = collector.getFirstReaction();

			if (reaction === null) {
				response.push(makePacket(SmallEventLotteryNoAnswerPacket, {}));
				return;
			}

			await withLockedPlayerAndMissionsSafe(player, "lottery endCallback", lockedPlayer =>
				runLotteryEndCallbackUnderLock(lockedPlayer, reaction, response, dataLottery));
		};

		const packet = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId]
			},
			endCallback
		)
			.block(player.keycloakId, BlockingConstants.REASONS.LOTTERY)
			.build();

		response.push(packet);
	}
};
