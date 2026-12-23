import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportReinforceSailAcceptPacketRes,
	CommandReportReinforceSailRefusePacketRes,
	CommandReportReinforceSailUnavailablePacketRes,
	CommandReportTravelSummaryRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorReinforceSail } from "../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	SAIL_DAMAGES, SailConstants, SailDamage
} from "../../../../Lib/src/constants/SailConstants";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { MaterialQuantity } from "../../../../Lib/src/types/MaterialQuantity";
import {
	asMilliseconds, millisecondsToSeconds
} from "../../../../Lib/src/utils/TimeUtils";
import { MaterialDataController } from "../../data/Material";
import { Materials } from "../database/game/models/Material";
import { Player } from "../database/game/models/Player";
import { Maps } from "../maps/Maps";
import { TravelTime } from "../maps/TravelTime";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";

/**
 * Whether the boat of the player can still go faster: a pause of the trip (sleep, occupation...) has to end first
 */
function isSailingBack(player: Player, date: Date): boolean {
	return Maps.isOnReturnBoat(player) && player.currentEffectFinished(date) && !Maps.isArrived(player, date);
}

/**
 * The damage of the sail changes from one crossing to another, not during a crossing: it is drawn from its departure
 */
export function getSailDamage(player: Player): SailDamage {
	const departure = Math.floor(millisecondsToSeconds(asMilliseconds(player.startTravelDate.valueOf())));
	return SAIL_DAMAGES[departure % SAIL_DAMAGES.length];
}

/**
 * Pick the materials reinforcing the sail among the cloth and thread of the player, those they own the most of first
 * @param stock - All the materials of the player
 * @returns null when the player does not own enough of them
 */
export function pickSailMaterials(stock: MaterialQuantity[]): MaterialQuantity[] | null {
	const usableIds = MaterialDataController.instance.getMaterialsFromType(SailConstants.MATERIAL_TYPE)
		.filter(material => material.rarity === SailConstants.MATERIAL_RARITY)
		.map(material => Number(material.id));
	const usable = stock
		.filter(material => usableIds.includes(material.materialId))
		.sort((a, b) => b.quantity - a.quantity || a.materialId - b.materialId);

	const picked: MaterialQuantity[] = [];
	let missing = SailConstants.MATERIAL_QUANTITY;
	for (const {
		materialId, quantity
	} of usable) {
		const taken = Math.min(quantity, missing);
		picked.push({
			materialId, quantity: taken
		});
		missing -= taken;
		if (missing === 0) {
			return picked;
		}
	}
	return null;
}

/**
 * What the report shows about the sail, on the boat leaving the PVE island only
 */
export async function buildSailData(player: Player, date: Date): Promise<Pick<CommandReportTravelSummaryRes, "sail">> {
	if (!isSailingBack(player, date)) {
		return {};
	}
	return { sail: { canReinforce: pickSailMaterials(await Materials.getPlayerMaterials(player.id)) !== null } };
}

/**
 * Spend the offered materials and bring the boat to the coast, no further: the time travelled is rewarded on arrival.
 * The player row lock serializes the check of the trip, the spending of the materials and the time travel
 * @returns false when the boat arrived or the materials are gone since the offer: nothing is spent
 */
async function reinforceSail(playerId: number, materials: MaterialQuantity[]): Promise<boolean> {
	return await Player.withLocked(playerId, async lockedPlayer => {
		const date = new Date();
		if (!isSailingBack(lockedPlayer, date) || !await Materials.consumeMaterials(lockedPlayer.id, materials)) {
			return false;
		}
		const { travelEndTime } = TravelTime.getTravelDataSimplified(lockedPlayer, date);
		await TravelTime.timeTravelMilliseconds(lockedPlayer, asMilliseconds(travelEndTime - date.valueOf()), NumberChangeReason.REINFORCE_SAIL);
		await lockedPlayer.save();
		return true;
	});
}

/**
 * Offer the player to reinforce the sail of the boat with their materials. Nothing is offered when it is not possible
 */
export async function offerToReinforceSail(player: Player, context: PacketContext, response: CrowniclesPacket[]): Promise<void> {
	if (!isSailingBack(player, new Date())) {
		return;
	}
	const materials = pickSailMaterials(await Materials.getPlayerMaterials(player.id));
	if (!materials) {
		return;
	}
	const damage = getSailDamage(player);

	const endCallback: EndCallback = async (collector, response) => {
		const reaction = collector.getFirstReaction();
		if (reaction?.reaction.type !== ReactionCollectorAcceptReaction.name) {
			response.push(makePacket(CommandReportReinforceSailRefusePacketRes, {}));
		}
		else if (await reinforceSail(player.id, materials)) {
			response.push(makePacket(CommandReportReinforceSailAcceptPacketRes, { damage }));
		}
		else {
			response.push(makePacket(CommandReportReinforceSailUnavailablePacketRes, {}));
		}
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.REPORT_REINFORCE_SAIL);
	};

	response.push(new ReactionCollectorInstance(
		new ReactionCollectorReinforceSail(damage, materials),
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1,
			mainPacket: false
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.REPORT_REINFORCE_SAIL)
		.build());
}
