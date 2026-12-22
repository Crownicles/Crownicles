import {
	describe, expect, it
} from "vitest";
import {
	ReactionCollectorGuildReimburse, ReactionCollectorGuildReimburseData
} from "../../../src/packets/interaction/ReactionCollectorGuildReimburse";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../src/packets/interaction/ReactionCollectorPacket";

describe("ReactionCollectorGuildReimburse", () => {
	it("asks to accept or refuse repaying the amount spent, once serialized for the front-end", () => {
		const packet = new ReactionCollectorGuildReimburse(350).creationPacket("collector-id", 1_700_000_000_000);

		expect(JSON.parse(JSON.stringify(packet))).toEqual({
			id: "collector-id",
			endTime: 1_700_000_000_000,
			data: {
				type: ReactionCollectorGuildReimburseData.name, data: { amount: 350 }
			},
			reactions: [
				{
					type: ReactionCollectorAcceptReaction.name, data: {}
				},
				{
					type: ReactionCollectorRefuseReaction.name, data: {}
				}
			]
		});
	});
});
