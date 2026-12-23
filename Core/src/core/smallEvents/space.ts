import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventSpacePacket } from "../../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { MissionsController } from "../missions/MissionsController";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import { PlayerSpecialItems } from "../database/game/models/PlayerSpecialItem";
import { getSkyAgenda } from "../sky/SkyAgenda";
import {
	getSkyNotebookProgress, rewardSkyNotebookUnderLock
} from "../sky/SkyRewards";

/**
 * The astronomer, met on the road: they give their telescope and tell what the sky holds
 */
export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,

	async executeSmallEvent(player, { response }): Promise<void> {
		// The astronomer keeps their place among the two seers of the missions
		await MissionsController.update(player, response, {
			missionId: "meetOracle",
			params: { tags: ["meetOracleSpace"] }
		});
		await MissionsController.update(player, response, {
			missionId: "meetAllOracles",
			params: { oracleId: "space" }
		});

		const stepsBefore = await getSkyNotebookProgress(player);
		const telescopeGiven = await PlayerSpecialItems.give(player.id, SPECIAL_ITEMS.TELESCOPE);
		const questReward = telescopeGiven ? await rewardSkyNotebookUnderLock(player, response, stepsBefore) : undefined;

		response.push(makePacket(SmallEventSpacePacket, {
			telescopeGiven,
			...questReward ? { questReward } : {},
			...await getSkyAgenda(new Date())
		}));
	}
};
