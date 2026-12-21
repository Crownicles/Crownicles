import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player, { Players } from "../../core/database/game/models/Player";
import {
	CommandLeagueRewardAlreadyClaimedPacketRes,
	CommandLeagueRewardNoPointsPacketRes,
	CommandLeagueRewardNotSundayPacketRes,
	CommandLeagueRewardPacketReq,
	CommandLeagueRewardSuccessPacketRes
} from "../../../../Lib/src/packets/commands/CommandLeagueRewardPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	generateRandomLootEnchantment, generateRandomLootLevel, giveItemToPlayer
} from "../../core/utils/ItemUtils";
import { crowniclesInstance } from "../../app";
import {
	getNextWeekDayMidnight, todayIsSunday
} from "../../../../Lib/src/utils/TimeUtils";
import { DayOfTheWeek } from "../../../../Lib/src/constants/TimeConstants";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
export default class LeagueRewardCommand {
	@commandRequires(CommandLeagueRewardPacketReq, {
		action: BLOCKABLE_ACTIONS.LEAGUE_REWARD,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: FightConstants.REQUIRED_LEVEL,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	static async execute(response: CrowniclesPacket[], player: Player, _packet: CommandLeagueRewardPacketReq, context: PacketContext, ignoreDate = false): Promise<void> {
		if (!ignoreDate && !todayIsSunday()) {
			response.push(makePacket(CommandLeagueRewardNotSundayPacketRes, {
				nextSunday: getNextWeekDayMidnight(DayOfTheWeek.SATURDAY)
			}));
			return;
		}
		if (player.gloryPointsLastSeason === 0) {
			response.push(makePacket(CommandLeagueRewardNoPointsPacketRes, {}));
			return;
		}

		// Block player before checking hasClaimedLeagueReward to prevent race condition
		BlockingUtils.blockPlayer(player.keycloakId, BlockingConstants.REASONS.LEAGUE_REWARD);

		try {
			if (await player.hasClaimedLeagueReward()) {
				response.push(makePacket(CommandLeagueRewardAlreadyClaimedPacketRes, {}));
				return;
			}
			const leagueLastSeason = player.getLeagueLastSeason();
			const scoreToAward = await player.getLastSeasonScoreToAward();
			const moneyToAward = leagueLastSeason.getMoneyToAward();
			const xpToAward = leagueLastSeason.getXPToAward();

			const scoreParameters = {
				response,
				amount: scoreToAward,
				reason: NumberChangeReason.LEAGUE_REWARD,
				ignoreBlessing: true
			};
			await player.addScore(scoreParameters);
			await player.addMoney({
				response,
				amount: moneyToAward,
				reason: NumberChangeReason.LEAGUE_REWARD,
				ignoreBlessing: true
			});
			await player.addExperience({
				response,
				amount: xpToAward,
				reason: NumberChangeReason.LEAGUE_REWARD
			});
			const item = leagueLastSeason.generateRewardItem();
			await giveItemToPlayer(response, context, player, item, {
				itemLevel: generateRandomLootLevel(),
				itemEnchantmentId: generateRandomLootEnchantment(item)
			});

			// Log the reward claim synchronously to ensure it's recorded before unblock
			await crowniclesInstance?.logsDatabase.logPlayerLeagueReward(player.keycloakId, leagueLastSeason.id);
			await player.save();

			response.push(makePacket(CommandLeagueRewardSuccessPacketRes, {
				score: scoreParameters.amount,
				money: moneyToAward,
				xp: xpToAward,
				gloryPoints: player.gloryPointsLastSeason,
				oldLeagueId: leagueLastSeason.id,
				rank: await Players.getLastSeasonGloryRankById(player.id)
			}));
		}
		finally {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.LEAGUE_REWARD);
		}
	}
}
