import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

const channels = vi.hoisted(() => ({
	sent: new Map<string, string>()
}));

vi.mock("../../../src/bot/CrowniclesShard", async () => ({
	...(await import("../../mocks/DiscordRenderMocks")).shardMock,
	discordConfig: {
		FRENCH_ANNOUNCEMENT_CHANNEL_ID: "french",
		ENGLISH_ANNOUNCEMENT_CHANNEL_ID: "english"
	},
	crowniclesClient: {
		channels: {
			fetch: (channelId: string): Promise<unknown> => Promise.resolve({
				send: ({ content }: { content: string }): Promise<unknown> => {
					channels.sent.set(channelId, content);
					return Promise.resolve({ react: (): Promise<void> => Promise.resolve() });
				}
			})
		}
	}
}));
vi.mock("../../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../../src/packetHandlers/handlers/commands/player/BlessingCommandPacketHandlers";
import { DiscordAnnouncement } from "../../../src/announcements/DiscordAnnouncement";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandBlessingPacketRes } from "../../../../Lib/src/packets/commands/CommandBlessingPacket";
import { BlessingAnnouncementPacket } from "../../../../Lib/src/packets/announcements/BlessingAnnouncementPacket";
import {
	BlessingConstants, BlessingType
} from "../../../../Lib/src/constants/BlessingConstants";
import { knownPlayers } from "../../mocks/DiscordRenderMocks";
import {
	dispatch, embedsOf, fakeCommand, setupRendering, singleMessage
} from "../../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

async function activeBlessing(lastTriggeredByKeycloakId: string): Promise<string> {
	const {
		interaction, context
	} = fakeCommand("Hero");
	await dispatch(context, makePacket(CommandBlessingPacketRes, {
		activeBlessingType: BlessingType.MONEY_BOOST,
		blessingEndAt: 1_800_000_000_000,
		lastTriggeredByKeycloakId,
		poolAmount: 0,
		poolThreshold: 1000,
		poolExpiresAt: 1_800_000_000_000,
		topContributorAmount: 0,
		totalContributors: 0
	}));
	return embedsOf(singleMessage(interaction))[0].description ?? "";
}

describe("blessing command after a grazer", () => {
	it("tells that the sky triggered the blessing", async () => {
		expect(await activeBlessing(BlessingConstants.SKY_TRIGGER)).toContain("Déclenchée par : **un astre passé tout près de la Terre**");
	});

	it("still names the player who triggered the blessing", async () => {
		knownPlayers.set("generous-keycloak-id", "Generous");

		expect(await activeBlessing("generous-keycloak-id")).toContain("Déclenchée par : **Generous**");
	});
});

describe("blessing announcement", () => {
	beforeEach(() => {
		channels.sent.clear();
		knownPlayers.set("generous-keycloak-id", "Generous");
	});

	async function announce(triggeredByKeycloakId: string): Promise<{
		french: string; english: string;
	}> {
		await DiscordAnnouncement.announceBlessing(makePacket(BlessingAnnouncementPacket, {
			blessingType: BlessingType.MONEY_BOOST,
			triggeredByKeycloakId,
			durationHours: 24,
			topContributorKeycloakId: "",
			topContributorAmount: 0,
			totalContributors: 0
		}));
		return {
			french: channels.sent.get("french") ?? "",
			english: channels.sent.get("english") ?? ""
		};
	}

	it("thanks no player when a grazer filled the pool by itself", async () => {
		const {
			french, english
		} = await announce(BlessingConstants.SKY_TRIGGER);

		expect(french).toContain("Un astre passé tout près de la Terre a fait vibrer les Pierres-Échos");
		expect(french).toContain("24 heures");
		for (const message of [french, english]) {
			expect(message).not.toBe("");
			expect(message).not.toContain("Generous");
			expect(message).not.toContain("{{");
			expect(message).not.toContain("blessingAnnouncement");
		}
	});

	it("names the player who filled the pool", async () => {
		const {
			french, english
		} = await announce("generous-keycloak-id");

		expect(french).toContain("Generous");
		expect(english).toContain("Generous");
		expect(french).not.toContain("astre");
	});
});
