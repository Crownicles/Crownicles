import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { offerGuildFoodReimbursement } from "../../../src/core/report/ReportGuildFoodReimbursement";
import { handleGuildDomainDepositTreasury } from "../../../src/core/report/ReportCityGuildDomainShopService";
import type { GuildFoodPurchase } from "../../../src/core/report/ReportCityFoodShopService";

type EndCallback = (collector: { getFirstReaction: () => { reaction: { type: string } } | null }, response: CrowniclesPacket[]) => Promise<void>;
const { collectors } = vi.hoisted(() => ({ collectors: [] as {
	options: { allowedPlayerKeycloakIds: string[] }; end: EndCallback;
}[] }));

vi.mock("../../../src/core/report/ReportCityGuildDomainShopService", () => ({ handleGuildDomainDepositTreasury: vi.fn() }));
vi.mock("../../../src/core/utils/ReactionsCollector", () => ({ ReactionCollectorInstance: class {
	constructor(_collector: unknown, _context: unknown, options: { allowedPlayerKeycloakIds: string[] }, end: EndCallback) {
		collectors.push({
			options, end
		});
	}

	build(): object {
		return { built: true };
	}
} }));

const CONTEXT = { keycloakId: "buyer" } as PacketContext;
const PURCHASE = {
	amount: 420, guildId: 7
} as GuildFoodPurchase;

/** Offers the reimbursement and lets the player answer it, or not at all. */
async function answerWith(reaction: string | null): Promise<void> {
	offerGuildFoodReimbursement(PURCHASE, CONTEXT, []);
	await collectors.at(-1)?.end({ getFirstReaction: () => reaction === null ? null : { reaction: { type: reaction } } }, []);
}

describe("offerGuildFoodReimbursement", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		collectors.length = 0;
	});

	it("asks the buyer alone", () => {
		const response: CrowniclesPacket[] = [];
		offerGuildFoodReimbursement(PURCHASE, CONTEXT, response);
		expect(response).toHaveLength(1);
		expect(collectors[0].options.allowedPlayerKeycloakIds).toEqual(["buyer"]);
	});

	it("pays the guild that was charged, whatever guild the player has joined since", async () => {
		await answerWith(ReactionCollectorAcceptReaction.name);
		expect(handleGuildDomainDepositTreasury).toHaveBeenCalledWith("buyer", expect.objectContaining({
			amount: 420, expectedGuildId: 7, isReimburse: true
		}), []);
	});

	it.each([ReactionCollectorRefuseReaction.name, null])("takes nothing from a player who answers %s", async reaction => {
		await answerWith(reaction);
		expect(handleGuildDomainDepositTreasury).not.toHaveBeenCalled();
	});
});
