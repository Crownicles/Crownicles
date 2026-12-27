import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../../core/database/game/models/Player";
import {
	CommandJoinBoatAcceptPacketRes,
	CommandJoinBoatNoGuildPacketRes,
	CommandJoinBoatNoMemberOnBoatPacketRes,
	CommandJoinBoatNotEnoughEnergyPacketRes,
	CommandJoinBoatNotEnoughGemsPacketRes,
	CommandJoinBoatNotTravellingPacketRes,
	CommandJoinBoatPacketReq,
	CommandJoinBoatRefusePacketRes,
	CommandJoinBoatTooManyRunsPacketRes
} from "../../../../Lib/src/packets/commands/CommandJoinBoatPacket";
import { PVEConstants } from "../../../../Lib/src/constants/PVEConstants";
import { LogsReadRequests } from "../../core/database/logs/LogsReadRequests";
import {
	Maps, OptionsStartBoatTravel
} from "../../core/maps/Maps";
import { MissionsController } from "../../core/missions/MissionsController";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	EndCallback, ReactionCollectorInstance
} from "../../core/utils/ReactionsCollector";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { ReactionCollectorJoinBoat } from "../../../../Lib/src/packets/interaction/ReactionCollectorJoinBoat";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { BlockingUtils } from "../../core/utils/BlockingUtils";
import { PlayerMissionsInfos } from "../../core/database/game/models/PlayerMissionsInfo";
import { TravelTime } from "../../core/maps/TravelTime";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";
import { PlayerActiveObjects } from "../../core/database/game/models/PlayerActiveObjects";
import { InventorySlots } from "../../core/database/game/models/InventorySlot";
import { withLockedPlayerAndMissionsSafe } from "../../core/utils/withLockedPlayerAndMissionsSafe";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { getFightAffectionWarning } from "../../core/alterations/AffectionFight";
import {
	endFinishedAlterationsUnderLock, settleFinishedAlterations
} from "../../core/alterations/PlayerAlterations";


/**
 * Check if the player can join the boat
 * @param player
 * @param response
 * @param playerActiveObjects
 */
async function canJoinBoat(player: Player, response: CrowniclesPacket[], playerActiveObjects: PlayerActiveObjects): Promise<boolean> {
	// The player must not be stopped in a city: joining the boat from there would grant a full trip's score for free
	if (player.insideCity) {
		response.push(makePacket(CommandJoinBoatNotTravellingPacketRes, {}));
		return false;
	}

	// Check if the player is still part of a guild
	if (!player.guildId) {
		response.push(makePacket(CommandJoinBoatNoGuildPacketRes, {}));
		return false;
	}

	// The player has been on the island too often this week
	if (await LogsReadRequests.getCountPVEIslandThisWeek(player.keycloakId, player.guildId) >= PVEConstants.TRAVEL_COST.length) {
		response.push(makePacket(CommandJoinBoatTooManyRunsPacketRes, {}));
		return false;
	}

	// No guild members on the boat
	const guildOnBoat = await Maps.getGuildMembersOnBoat(player);
	if (guildOnBoat.length === 0) {
		response.push(makePacket(CommandJoinBoatNoMemberOnBoatPacketRes, {}));
		return false;
	}

	// The player doesn't have enough energy
	if (!player.hasEnoughEnergyToFight(playerActiveObjects)) {
		response.push(makePacket(CommandJoinBoatNotEnoughEnergyPacketRes, {}));
		return false;
	}
	return true;
}

/**
 * Handle the acceptation
 * @param player
 * @param response
 * @param playerActiveObjects
 */
async function acceptJoinBoatUnderLock(player: Locked<Player>, response: CrowniclesPacket[], playerActiveObjects: PlayerActiveObjects): Promise<void> {
	// Boarding empties the activity slot: a sleep already over must first give its health and its cure, like in /report
	await endFinishedAlterationsUnderLock(player, {
		response,
		notify: true
	});

	if (!await canJoinBoat(player, response, playerActiveObjects)) {
		return;
	}

	const price = await player.getTravelCostThisWeek();
	const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	if (missionInfo.gems < price) {
		response.push(makePacket(CommandJoinBoatNotEnoughGemsPacketRes, {}));
		return;
	}

	// Gain Score
	const gainScore = await TravelTime.joinBoatScore(player);
	const scoreParameters = {
		amount: gainScore,
		response,
		reason: NumberChangeReason.JOIN_BOAT
	};
	await player.addScore(scoreParameters);

	// Start the travel
	const anotherMemberOnBoat = await Maps.getGuildMembersOnBoat(player);
	const options: OptionsStartBoatTravel = {
		startTravelTimestamp: Date.now(),
		anotherMemberOnBoat: anotherMemberOnBoat[0],
		price
	};
	await Maps.startBoatTravel(player, options, NumberChangeReason.PVE_ISLAND, response);
	await MissionsController.update(player, response, { missionId: "joinMemberOnBoat" });
	await MissionsController.update(player, response, {
		missionId: "joinPVEIsland",
		set: true
	});
	response.push(makePacket(CommandJoinBoatAcceptPacketRes, { score: scoreParameters.amount }));
	await player.save();
}

function endCallback(player: Player, playerActiveObjects: PlayerActiveObjects): EndCallback {
	return async (collector, response): Promise<void> => {
		try {
			const reaction = collector.getFirstReaction();
			if (reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name) {
				await withLockedPlayerAndMissionsSafe(player, "join boat", lockedPlayer =>
					acceptJoinBoatUnderLock(lockedPlayer, response, playerActiveObjects));
			}
			else {
				response.push(makePacket(CommandJoinBoatRefusePacketRes, {}));
			}
		}
		finally {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.PVE_ISLAND);
		}
	};
}

export default class JoinBoatCommand {
	@commandRequires(CommandJoinBoatPacketReq, {
		action: BLOCKABLE_ACTIONS.JOIN_BOAT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: PVEConstants.MIN_LEVEL,
		guildNeeded: true,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	async execute(response: CrowniclesPacket[], player: Player, _packet: CommandJoinBoatPacketReq, context: PacketContext): Promise<void> {
		await settleFinishedAlterations(player, response);
		const playerActiveObjects = await InventorySlots.getPlayerActiveObjects(player.id);
		if (!await canJoinBoat(player, response, playerActiveObjects)) {
			return;
		}
		const price = await player.getTravelCostThisWeek();

		const collector = new ReactionCollectorJoinBoat(
			price,
			{
				current: player.getCumulativeEnergy(playerActiveObjects),
				max: player.getMaxCumulativeEnergy(playerActiveObjects)
			},
			getFightAffectionWarning(player, playerActiveObjects.weapon.itemEnchantmentId),
			await TravelTime.guaranteedJoinBoatScore(player)
		);

		const collectorPacket = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId],
				reactionLimit: 1
			},
			endCallback(player, playerActiveObjects)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.PVE_ISLAND)
			.build();

		response.push(collectorPacket);
	}
}
