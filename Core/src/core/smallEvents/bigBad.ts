/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import {
	SmallEventDataController, SmallEventFuncs
} from "../../data/SmallEvent";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { TravelTime } from "../maps/TravelTime";
import { MissionsController } from "../missions/MissionsController";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventBigBadPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket";
import { Maps } from "../maps/Maps";
import { Effect } from "../../../../Lib/src/types/Effect";
import { SmallEventBigBadKind } from "../../../../Lib/src/types/SmallEventBigBadKind";
import { applySmallEventDamageUnderLock } from "./eventDamage";
import {
	snapshotAffection, tellFallenAffection
} from "../alterations/AffectionSheet";

type BigBadProperties = {
	alterationStories: {
		[key: string]: {
			alte: string;
			tags?: string[];
		};
	};
};

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent: async (player, { response }): Promise<void> => {
		const packet = makePacket(SmallEventBigBadPacket, {
			kind: RandomUtils.crowniclesRandom.integer(0, 2),
			lifeLost: 0,
			receivedStory: "",
			moneyLost: 0
		});
		const bigBadProperties = SmallEventDataController.instance.getById("bigBad")!.getProperties<BigBadProperties>();
		switch (packet.kind) {
			case SmallEventBigBadKind.LIFE_LOSS:
				packet.lifeLost = await applySmallEventDamageUnderLock(player, response, packet, RandomUtils.rangedInt(SmallEventConstants.BIG_BAD.HEALTH));
				break;
			case SmallEventBigBadKind.ALTERATION: {
				packet.receivedStory = RandomUtils.crowniclesRandom.pick(Object.keys(bigBadProperties.alterationStories));
				const {
					alte, tags
				} = bigBadProperties.alterationStories[packet.receivedStory];
				packet.effectId = alte;
				const resolvedEffect = Effect.getById(alte);
				if (resolvedEffect) {
					const previous = snapshotAffection(player);
					await TravelTime.applyEffect(player, resolvedEffect, 0, {
						reason: NumberChangeReason.SMALL_EVENT, response
					});
					await tellFallenAffection(player, resolvedEffect, response, previous);
				}
				if (tags) {
					for (const tag of tags) {
						await MissionsController.update(player, response, {
							missionId: tag,
							params: { tags }
						});
					}
				}
				break;
			}
			default:
				packet.moneyLost = RandomUtils.rangedInt(SmallEventConstants.BIG_BAD.MONEY);
				await player.addMoney({
					amount: -packet.moneyLost,
					response,
					reason: NumberChangeReason.SMALL_EVENT
				});
				break;
		}
		response.push(packet);
		await player.save();
	}
};
