import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", () => ({
	crowniclesClient: {}
}));
vi.mock("../../src/bot/DiscordCache", () => ({
	DiscordCache: { getInteraction: vi.fn(() => ({ userLanguage: "fr" })) }
}));

import { CrowniclesHistoryCachedMessage } from "../../src/messages/CrowniclesHistoryCachedMessage";
import { CommandFightHistoryItemPacket } from "../../../Lib/src/packets/fights/FightHistoryItemPacket";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";

const context = {
	discord: {
		interaction: "interaction-id",
		language: "fr"
	}
} as PacketContext;

async function getHistoryLine(fightActionId: string): Promise<string> {
	const message = new CrowniclesHistoryCachedMessage("original-message-id");
	vi.spyOn(message, "post").mockResolvedValue(null as never);
	await message.updateMessage({
		monsterId: "shinyElementary",
		fightActionId,
		status: "normal"
	} as CommandFightHistoryItemPacket, context);
	return message.historyContent;
}

describe("CrowniclesHistoryCachedMessage attack sentences (#5193)", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it.each([
		["elementaryPiercingAttack", "un Éclat élémentaire"],
		["lowBlow", "un Coup déloyal"],
		["simpleAttack", "une Attaque simple"]
	])("agrees the article with the name of %s", async (fightActionId, expected) => {
		expect(await getHistoryLine(fightActionId)).toContain(` ${expected} !`);
	});
});
