import { SmallEventFuncs } from "../../data/SmallEvent";
import Player from "../database/game/models/Player";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	SmallEventGoToPVEIslandAcceptPacket,
	SmallEventGoToPVEIslandNoAnswerPacket,
	SmallEventGoToPVEIslandNotEnoughGemsPacket,
	SmallEventGoToPVEIslandRefusePacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventGoToPVEIslandPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	Maps, OptionsStartBoatTravel
} from "../maps/Maps";
import { PVEConstants } from "../../../../Lib/src/constants/PVEConstants";
import { MissionsController } from "../missions/MissionsController";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { BlockingUtils } from "../utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { ReactionCollectorGoToPVEIsland } from "../../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { TravelTime } from "../maps/TravelTime";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import { getAffectionWithFlag } from "../alterations/AffectionFlags";

type GoToPveIslandMissionId = "joinPVEIsland";

const GO_TO_PVE_ISLAND_MISSION_ID: GoToPveIslandMissionId = "joinPVEIsland";

export const smallEventFuncs: SmallEventFuncs = {
	async canBeExecuted(player: Player): Promise<boolean> {
		if (!player.guildId) {
			return false;
		}
		const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);
		return player.level >= PVEConstants.MIN_LEVEL
			&& Maps.isNearWater(player)
			&& player.hasEnoughEnergyToFight(playerActiveObjects)
			&& await PlayerSmallEvents.playerSmallEventCount(player.id, SmallEventConstants.UNIQUE_EVENT_IDS.GO_TO_PVE_ISLAND) === 0
			&& await LogsReadRequests.getCountPVEIslandThisWeek(player.keycloakId, player.guildId) < PVEConstants.TRAVEL_COST.length;
	},

	async executeSmallEvent(player, {
		response, context
	}): Promise<void> {
		const price = await player.getTravelCostThisWeek();
		const anotherMemberOnBoat = await Maps.getGuildMembersOnBoat(player);
		const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);

		// A frightened player does not dare to board: the collector only offers to refuse, so nothing is ever paid
		const collector = new ReactionCollectorGoToPVEIsland(
			price,
			player.getCumulativeEnergy(playerActiveObjects),
			player.getMaxCumulativeEnergy(playerActiveObjects),
			getAffectionWithFlag(player, "fearful")?.id
		);

		const endCallback: EndCallback = async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.PVE_ISLAND);

			const reaction = collector.getFirstReaction();

			if (reaction === null) {
				// Timeout - no response from user
				response.push(makePacket(SmallEventGoToPVEIslandNoAnswerPacket, {}));
				return;
			}

			if (reaction.reaction.type !== ReactionCollectorAcceptReaction.name) {
				// User clicked refuse button
				response.push(makePacket(SmallEventGoToPVEIslandRefusePacket, {}));
				return;
			}

			await withLockedPlayerAndMissionsSafe(player, "goToPVEIsland endCallback", async lockedPlayer => {
				const missionInfo = await PlayerMissionsInfos.getOfPlayer(lockedPlayer.id);
				if (missionInfo.gems < price) {
					response.push(makePacket(SmallEventGoToPVEIslandNotEnoughGemsPacket, {}));
					return;
				}
				const options: OptionsStartBoatTravel = {
					startTravelTimestamp: Date.now(),
					anotherMemberOnBoat: anotherMemberOnBoat[0],
					price
				};
				const gainScore = await TravelTime.joinBoatScore(lockedPlayer);
				const scoreParameters = {
					amount: gainScore,
					response,
					reason: NumberChangeReason.SMALL_EVENT
				};
				await lockedPlayer.addScore(scoreParameters);

				await Maps.startBoatTravel(lockedPlayer, options, NumberChangeReason.SMALL_EVENT, response);
				await MissionsController.update(lockedPlayer, response, {
					missionId: GO_TO_PVE_ISLAND_MISSION_ID,
					set: true
				});
				response.push(makePacket(SmallEventGoToPVEIslandAcceptPacket, {
					alone: !anotherMemberOnBoat.length, pointsWon: scoreParameters.amount
				}));
			});
		};

		const packet = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			endCallback
		)
			.block(player.keycloakId, BlockingConstants.REASONS.PVE_ISLAND)
			.build();

		response.push(packet);
	}
};
