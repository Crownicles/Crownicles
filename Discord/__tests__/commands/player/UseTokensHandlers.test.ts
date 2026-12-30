import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/DiscordCache", () => ({
	DiscordCache: {
		getInteraction: vi.fn(),
		getButtonInteraction: vi.fn(),
		cacheInteraction: vi.fn()
	}
}));

const publish = vi.hoisted(() => vi.fn());

vi.mock("../../../src/bot/DiscordMQTT", () => ({ DiscordMQTT: { globalMqttClient: { publish } } }));

vi.mock("../../../src/bot/CrowniclesShard", () => ({
	discordConfig: { PREFIX: "test" },
	keycloakConfig: {},
	shardId: 0
}));

import { DiscordCache } from "../../../src/bot/DiscordCache";
import {
	handleUseTokensAccept, handleUseTokensRefuse
} from "../../../src/commands/player/report/useTokens/UseTokensHandlers";
import { CommandReportUseTokensAcceptPacketRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";

const user = {
	id: "user",
	displayName: "Tester",
	displayAvatarURL: (): string => "https://example.com/avatar.png"
};

const acceptPacket = {
	tokensSpent: 1,
	isArrived: false
} as CommandReportUseTokensAcceptPacketRes;

function contextAfterClick(buttonInteraction?: string): PacketContext {
	return {
		keycloakId: "keycloak",
		discord: {
			user: "user",
			channel: "channel",
			interaction: "report-interaction",
			language: "fr",
			shardId: 0,
			...buttonInteraction ? { buttonInteraction } : {}
		}
	} as PacketContext;
}

describe("use tokens response (#5059, #5226)", () => {
	const commandInteraction = {
		userLanguage: "fr",
		user,
		followUp: vi.fn()
	};

	beforeEach(() => {
		commandInteraction.followUp.mockReset();
		vi.mocked(DiscordCache.getInteraction).mockReturnValue(commandInteraction as never);
		vi.mocked(DiscordCache.getButtonInteraction).mockReset();
		vi.mocked(DiscordCache.cacheInteraction).mockClear();
		publish.mockClear();
	});

	function acknowledgedClick(): {
		id: string; message: { edit: ReturnType<typeof vi.fn> }; editReply: ReturnType<typeof vi.fn>;
	} {
		const click = {
			id: "acknowledged-click",
			message: { edit: vi.fn() },
			editReply: vi.fn()
		};
		vi.mocked(DiscordCache.getButtonInteraction).mockReturnValue(click as never);
		return click;
	}

	it("replaces the confirmation with the spent tokens, without asking the player to run the report", async () => {
		const click = acknowledgedClick();

		await handleUseTokensAccept(acceptPacket, contextAfterClick(click.id));

		const [{ embeds: [embed] }] = click.message.edit.mock.calls[0];
		expect(embed.data.description).toContain("**1 jeton**");
		expect(embed.data.description).not.toContain("report");
		expect(click.editReply).not.toHaveBeenCalled();
		expect(commandInteraction.followUp).not.toHaveBeenCalled();
	});

	it("requests the report as a command of the click, so its answer does not overwrite an earlier message", async () => {
		const click = acknowledgedClick();

		await handleUseTokensAccept(acceptPacket, contextAfterClick(click.id));

		expect(DiscordCache.cacheInteraction).toHaveBeenCalledWith(click);
		const sent = JSON.parse(publish.mock.calls[0][1]);
		expect(sent.packet.name).toBe("CommandReportPacketReq");
		expect(sent.context.discord.interaction).toBe(click.id);
		expect(sent.context.discord).not.toHaveProperty("buttonInteraction");
	});

	it("asks the player to run the report when the click could not be acknowledged", async () => {
		vi.mocked(DiscordCache.getButtonInteraction).mockReturnValue(null);

		await handleUseTokensAccept(acceptPacket, contextAfterClick("expired-click"));

		expect(commandInteraction.followUp).toHaveBeenCalledOnce();
		expect(commandInteraction.followUp.mock.calls[0][0].embeds[0].data.description).toContain("Un événement vous attend");
		expect(publish).not.toHaveBeenCalled();
	});

	it("tells a player who arrived to run the report when the click could not be acknowledged", async () => {
		vi.mocked(DiscordCache.getButtonInteraction).mockReturnValue(null);

		await handleUseTokensAccept({
			...acceptPacket, isArrived: true
		}, contextAfterClick("expired-click"));

		expect(commandInteraction.followUp.mock.calls[0][0].embeds[0].data.description).toContain("arrivé à destination");
	});

	it("displays nothing when the confirmation ended without any click", async () => {
		await handleUseTokensRefuse(contextAfterClick());

		expect(commandInteraction.followUp).not.toHaveBeenCalled();
	});
});
