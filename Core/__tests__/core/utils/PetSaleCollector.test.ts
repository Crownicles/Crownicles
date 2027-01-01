import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { createPetSaleCollector } from "../../../src/core/utils/PetSaleCollector";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import {
	CollectCallback, ReactionCollectorController, ReactionCollectorInstance
} from "../../../src/core/utils/ReactionsCollector";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandPetSellCancelPacket,
	CommandPetSellNotEnoughMoneyError, CommandPetSellSuccessPacket
} from "../../../../Lib/src/packets/commands/CommandPetSellPacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { ReactionCollectorPetSellData } from "../../../../Lib/src/packets/interaction/ReactionCollectorPetSell";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { OwnedPet } from "../../../../Lib/src/types/OwnedPet";

const SELLER = "seller";
const BUYER = "buyer";
const STRANGER = "stranger";
const PET: OwnedPet = {
	typeId: 1, nickname: "Rex", rarity: 1, sex: "m", loveLevel: 3, force: 8, feedDelay: 3
};
const APP_CONTEXT: PacketContext = {
	keycloakId: SELLER, frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}
};
const DISCORD_CONTEXT = {
	keycloakId: SELLER, frontEndOrigin: "discord", frontEndSubOrigin: "", discord: {}
} as PacketContext;

type Reaction = typeof ReactionCollectorAcceptReaction | typeof ReactionCollectorRefuseReaction;

let sent: Map<string, string[]>;
let delivered: CrowniclesPacket[];
let opened: ReactionCollectorInstance[];

function namesOf(packets: CrowniclesPacket[]): string[] {
	return packets.map(packet => packet.constructor.name);
}

function saleConcluded(): CommandPetSellSuccessPacket {
	return makePacket(CommandPetSellSuccessPacket, {
		guildName: "Aurore", treasuryEarned: 475, pet: PET
	});
}

/** A sale going through, as the sell command concludes it */
const conclude: CollectCallback = async (collector, _reaction, _keycloakId, response) => {
	response.push(saleConcluded());
	await collector.end(response);
};

/** A buyer who cannot pay: the sell command tells them and leaves the sale open */
const lackMoney: CollectCallback = (_collector, _reaction, _keycloakId, response) => {
	response.push(makePacket(CommandPetSellNotEnoughMoneyError, { missingMoney: 5 }));
};

function openSale(context: PacketContext, onAccept: CollectCallback, offer: Partial<ReactionCollectorPetSellData> = { buyerKeycloakId: BUYER }): ReactionCollectorInstance {
	const collector = createPetSaleCollector({
		sellerKeycloakId: SELLER, price: 500, pet: PET, ...offer
	}, context, onAccept);
	collector.build();
	opened.push(collector);
	return collector;
}

async function react(collector: ReactionCollectorInstance, keycloakId: string, reaction: Reaction): Promise<string[]> {
	const response: CrowniclesPacket[] = [];
	await collector.react(keycloakId, collector.creationPacket.reactions.findIndex(({ type }) => type === reaction.name), response);
	return namesOf(response);
}

function isSellerBlocked(): boolean {
	return BlockingUtils.isPlayerBlockedWithReason(SELLER, BlockingConstants.REASONS.PET_SELL);
}

beforeEach(() => {
	vi.useFakeTimers();
	sent = new Map();
	delivered = [];
	opened = [];
	vi.spyOn(PacketUtils, "sendPackets").mockImplementation((context, packets) => {
		delivered.push(...packets);
		sent.set(context.keycloakId!, [...sent.get(context.keycloakId!) ?? [], ...namesOf(packets)]);
	});
});

afterEach(async () => {
	for (const collector of opened) {
		await collector.end([]);
	}
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("a pet sale in the app", () => {
	it("shows the sale to both sides and holds the seller until it ends", async () => {
		const collector = openSale(APP_CONTEXT, conclude);
		for (const keycloakId of [SELLER, BUYER]) {
			expect(ReactionCollectorController.getCollectorsOfPlayer(keycloakId)).toContain(collector);
		}
		expect(isSellerBlocked()).toBe(true);

		await react(collector, BUYER, ReactionCollectorAcceptReaction);

		expect(isSellerBlocked()).toBe(false);
		expect(ReactionCollectorController.getCollectorsOfPlayer(BUYER)).not.toContain(collector);
	});

	it("tells the seller that the buyer accepted", async () => {
		const response = await react(openSale(APP_CONTEXT, conclude), BUYER, ReactionCollectorAcceptReaction);

		expect(response).toEqual(["CommandPetSellSuccessPacket", "ReactionCollectorStopPacket"]);
		expect(sent).toEqual(new Map([[SELLER, response]]));
	});

	it("ends the sale when the buyer cannot conclude it, and tells the seller why", async () => {
		const collector = openSale(APP_CONTEXT, lackMoney);

		await react(collector, BUYER, ReactionCollectorAcceptReaction);

		expect(collector.hasEnded).toBe(true);
		expect(sent).toEqual(new Map([[SELLER, ["CommandPetSellNotEnoughMoneyError", "ReactionCollectorStopPacket"]]]));
	});

	it("keeps from the other side what only concerns the one who answered", async () => {
		const collector = openSale(APP_CONTEXT, async (sale, reaction, keycloakId, response) => {
			response.push(makePacket(ErrorInternalPacket, { reason: "Only for the buyer" }));
			await conclude(sale, reaction, keycloakId, response);
		});

		expect(await react(collector, BUYER, ReactionCollectorAcceptReaction)).toContain("ErrorInternalPacket");
		expect(sent.get(SELLER)).toEqual(["CommandPetSellSuccessPacket", "ReactionCollectorStopPacket"]);
	});

	it.each([
		{
			author: SELLER, told: BUYER
		},
		{
			author: BUYER, told: SELLER
		}
	])("lets the $author cancel and tells the $told", async ({
		author, told
	}) => {
		const collector = openSale(APP_CONTEXT, conclude);

		const response = await react(collector, author, ReactionCollectorRefuseReaction);

		expect(response).toEqual(["CommandPetSellCancelPacket", "ReactionCollectorStopPacket"]);
		expect(sent).toEqual(new Map([[told, response]]));
		expect(delivered[0]).toEqual(makePacket(CommandPetSellCancelPacket, { byOtherPlayer: true }));
		expect(isSellerBlocked()).toBe(false);
	});

	it("ignores a player the pet was not offered to", async () => {
		const collector = openSale(APP_CONTEXT, conclude);

		expect(await react(collector, STRANGER, ReactionCollectorAcceptReaction)).toEqual([]);
		expect(collector.hasEnded).toBeFalsy();
		expect(sent.size).toBe(0);
	});

	it("tells both sides when nobody answered in time", async () => {
		openSale(APP_CONTEXT, conclude);

		await vi.advanceTimersByTimeAsync(Constants.MESSAGES.COLLECTOR_TIME);

		const outcome = ["CommandPetSellNoOneAvailableErrorPacket", "ReactionCollectorStopPacket"];
		expect([...sent].map(([keycloakId, names]) => [keycloakId, [...names].sort()])).toEqual([[BUYER, outcome], [SELLER, outcome]]);
		expect(isSellerBlocked()).toBe(false);
	});

	it("neither concludes twice nor claims nobody came while an answer is being processed", async () => {
		let finish = (): void => {};
		const processing = new Promise<void>(resolve => {
			finish = resolve;
		});
		const onAccept = vi.fn<CollectCallback>(async (_collector, _reaction, _keycloakId, response) => {
			await processing;
			response.push(saleConcluded());
		});
		const collector = openSale(APP_CONTEXT, onAccept);

		const accepting = react(collector, BUYER, ReactionCollectorAcceptReaction);
		await react(collector, BUYER, ReactionCollectorAcceptReaction);
		expect(await react(collector, SELLER, ReactionCollectorRefuseReaction)).toEqual([]);
		await vi.advanceTimersByTimeAsync(Constants.MESSAGES.COLLECTOR_TIME);
		finish();

		expect(await accepting).toEqual(["CommandPetSellSuccessPacket"]);
		expect(onAccept).toHaveBeenCalledOnce();
		expect(sent.get(SELLER)).toEqual(["ReactionCollectorStopPacket", "CommandPetSellSuccessPacket"]);
		expect(sent.get(BUYER)).toEqual(["ReactionCollectorStopPacket"]);
	});
});

describe("a pet sale on Discord", () => {
	it("stays open to the next buyers when one cannot conclude it", async () => {
		const collector = openSale(DISCORD_CONTEXT, lackMoney, {});

		expect(await react(collector, STRANGER, ReactionCollectorAcceptReaction)).toEqual(["CommandPetSellNotEnoughMoneyError"]);
		expect(await react(collector, BUYER, ReactionCollectorAcceptReaction)).toEqual(["CommandPetSellNotEnoughMoneyError"]);
		expect(collector.hasEnded).toBeFalsy();
		expect(isSellerBlocked()).toBe(true);
	});

	it("can only be cancelled by the seller, in the channel both sides read", async () => {
		const collector = openSale(DISCORD_CONTEXT, conclude);

		expect(await react(collector, BUYER, ReactionCollectorRefuseReaction)).toEqual(["CommandPetSellOnlyOwnerCanCancelErrorPacket"]);
		expect(collector.hasEnded).toBeFalsy();

		expect(await react(collector, SELLER, ReactionCollectorRefuseReaction)).toContain("CommandPetSellCancelPacket");
		expect(collector.hasEnded).toBe(true);
		expect(sent.size).toBe(0);
	});

	it("tells once in the channel that nobody came", async () => {
		openSale(DISCORD_CONTEXT, conclude);

		await vi.advanceTimersByTimeAsync(Constants.MESSAGES.COLLECTOR_TIME);

		expect([...sent.keys()]).toEqual([SELLER]);
		expect(sent.get(SELLER)).toContain("CommandPetSellNoOneAvailableErrorPacket");
	});
});
