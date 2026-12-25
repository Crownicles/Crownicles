/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { TravelTime } from "../maps/TravelTime";
import { Effect } from "../../../../Lib/src/types/Effect";
import { applySmallEventDamageUnderLock } from "./eventDamage";
import {
	SmallEventBadIssue,
	SmallEventSmallBadPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { isOnboarding } from "../onboarding/OnboardingSmallEvents";

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent: async (player, { response }): Promise<void> => {
		const packet: SmallEventSmallBadPacket = new SmallEventSmallBadPacket();
		packet.issue = RandomUtils.crowniclesRandom.pick(Object.values(SmallEventBadIssue)) as SmallEventBadIssue;

		// Queue the journal before any packets produced by the outcome, then fill in the actual loss.
		response.push(packet);
		switch (packet.issue) {
			case SmallEventBadIssue.HEALTH:
				packet.amount = await applySmallEventDamageUnderLock(player, response, packet, RandomUtils.rangedInt(SmallEventConstants.SMALL_BAD.HEALTH));
				break;

			case SmallEventBadIssue.MONEY:
				packet.amount = RandomUtils.rangedInt(SmallEventConstants.SMALL_BAD.MONEY);
				await player.addMoney({
					amount: -packet.amount, response, reason: NumberChangeReason.SMALL_EVENT
				});
				break;

			default: {
				packet.amount = RandomUtils.rangedInt(SmallEventConstants.SMALL_BAD.TIME) * 5;

				// A newcomer is never put to sleep: sleep cannot be shortened with tokens, unlike an occupation
				const canSleep = !isOnboarding(await PlayerMissionsInfos.getOfPlayer(player.id));
				const effect = canSleep && RandomUtils.crowniclesRandom.bool(SmallEventConstants.SMALL_BAD.SLEEPING_PROBABILITY)
					? Effect.SLEEPING
					: Effect.OCCUPIED;
				packet.effectId = effect.id;
				await TravelTime.applyEffect(player, effect, packet.amount, { reason: NumberChangeReason.SMALL_EVENT });
				break;
			}
		}

		await player.save();
	}
};
