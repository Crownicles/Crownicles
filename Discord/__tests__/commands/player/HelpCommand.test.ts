import {
	describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/CrowniclesShard", async () => (await import("../../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../../mocks/DiscordRenderMocks")).loggerMock);

import { commandInfo } from "../../../src/commands/player/HelpCommand";
import { HelpConstants } from "../../../../Lib/src/constants/HelpConstants";
import { CommandHelpPacketReq } from "../../../../Lib/src/packets/commands/CommandHelpPacket";
import { LANGUAGE } from "../../../../Lib/src/Language";

type HelpReply = {
	embeds: { data: { description?: string } }[];
	components: { components: { data: { url?: string } }[] }[];
};

describe("help command", () => {
	it("leads to the player's guide and lets the campaign count the help", async () => {
		const reply = vi.fn().mockResolvedValue(undefined);
		const interaction = {
			options: { get: vi.fn().mockReturnValue(null) },
			userLanguage: LANGUAGE.FRENCH,
			inGuild: (): boolean => false,
			user: {
				displayName: "Procion",
				displayAvatarURL: (): string => "https://avatar"
			},
			reply
		};

		const packet = await commandInfo.getPacket(interaction as never, {} as never);

		expect(packet).toBeInstanceOf(CommandHelpPacketReq);
		const [message] = reply.mock.calls[0] as [HelpReply];
		expect(message.embeds[0].data.description).toContain(HelpConstants.GUIDE_URL);
		expect(message.components[0].components.map(button => button.data.url)).toEqual([HelpConstants.GUIDE_URL]);
	});
});
