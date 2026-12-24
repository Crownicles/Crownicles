import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/CommandRequirementHandlers";
import { makePacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { RequirementEffectPacket } from "../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { CommandReportUseTokensPacketReq } from "../../../Lib/src/packets/commands/CommandReportPacket";
import {
	ACTIVITY_EXITS, ALTERATION_REMEDIES
} from "../../../Lib/src/constants/AlterationConstants";
import {
	AFFECTION_FLAG_BLOCKS, AffectionBlockingFlag, BlockableAction
} from "../../../Lib/src/constants/AlterationBlockingConstants";
import { REMEDY_SOURCES } from "../../../Lib/src/constants/AffectionSheetConstants";
import { PacketUtils } from "../../src/utils/PacketUtils";
import { DiscordCache } from "../../src/bot/DiscordCache";
import { CrowniclesInteraction } from "../../src/messages/CrowniclesInteraction";
import { ButtonInteraction } from "discord.js";
import {
	clickOn, componentsOf, dispatch, embedsOf, fakeClick, fakeCommand, fakeUser, latestCollector, sentPackets, setupRendering,
	singleMessage
} from "../mocks/DiscordRenderHarness";

const MINUTE_MS = 60_000;

beforeAll(() => {
	setupRendering();
});

const THEMATIC_REFUSALS = (Object.entries(AFFECTION_FLAG_BLOCKS) as [AffectionBlockingFlag, readonly BlockableAction[]][])
	.flatMap(([flag, actions]) => actions.map((action): [AffectionBlockingFlag, BlockableAction] => [flag, action]));

describe("A command refused by an alteration", () => {
	beforeEach(() => {
		vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
	});

	it("tells the activity, its remaining time, and offers its exits as buttons", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "occupied",
			remainingTime: 30 * MINUTE_MS,
			exits: [ACTIVITY_EXITS.TOKENS]
		}));

		const message = singleMessage(command.interaction);
		expect(embedsOf(message)[0].author?.name).toContain("occupé");
		expect(embedsOf(message)[0].description).toMatch(/<t:\d+:R>/u);
		expect(componentsOf(message).map(component => component.label)).toEqual(["Avancer avec des jetons"]);

		await clickOn(latestCollector(command.interaction), fakeClick(command.interaction.user, `alterationExit_${ACTIVITY_EXITS.TOKENS}`));

		const sent = sentPackets(CommandReportUseTokensPacketReq);
		expect(sent).toHaveLength(1);
		expect(sent[0].context).toBe(command.context);
	});

	it("sends the exit once, and never for another player", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "working",
			remainingTime: 30 * MINUTE_MS,
			exits: [ACTIVITY_EXITS.TOKENS]
		}));
		const collector = latestCollector(command.interaction);

		await clickOn(collector, fakeClick(fakeUser("Other"), `alterationExit_${ACTIVITY_EXITS.TOKENS}`));
		expect(sentPackets()).toHaveLength(0);

		await clickOn(collector, fakeClick(command.interaction.user, `alterationExit_${ACTIVITY_EXITS.TOKENS}`));
		expect(sentPackets()).toHaveLength(1);
		expect(collector.ended).toBe(true);
	});

	it("sends a single request for a double click", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "working",
			remainingTime: 30 * MINUTE_MS,
			exits: [ACTIVITY_EXITS.TOKENS]
		}));
		const collector = latestCollector(command.interaction);
		const click = (): Promise<void> => clickOn(collector, fakeClick(command.interaction.user, `alterationExit_${ACTIVITY_EXITS.TOKENS}`));

		await Promise.all([click(), click()]);

		expect(sentPackets()).toHaveLength(1);
	});

	it.each([
		["exits", { currentEffectId: "working", exits: [ACTIVITY_EXITS.TOKENS] }],
		["remedies", {
			currentEffectId: "confounded",
			affectionRefusal: {
				flag: "disoriented", action: "joinBoat"
			},
			affectionSheet: {
				affectionId: "confounded", endTime: Date.now() + MINUTE_MS, effects: [], remedies: []
			}
		}]
	])("edits the ephemeral refusal through its interaction once the time to use its %s is over", async (_action, refusal) => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			remainingTime: 30 * MINUTE_MS, ...refusal
		} as RequirementEffectPacket));
		command.interaction.messages.length = 0;

		latestCollector(command.interaction).stop("time");
		await vi.waitFor(() => expect(command.interaction.messages).toHaveLength(1));

		expect(command.interaction.messages[0].method).toBe("webhook.editMessage");
	});

	it("offers no exit to another player refused while answering the command", async () => {
		const command = fakeCommand("Seller");
		const click = fakeClick(fakeUser("Buyer"), "accept");
		DiscordCache.cacheButtonInteraction(CrowniclesInteraction.cast(click as unknown as ButtonInteraction, command.interaction.userLanguage));
		await dispatch({
			...command.context,
			discord: {
				...command.discord,
				buttonInteraction: click.id
			}
		}, makePacket(RequirementEffectPacket, {
			currentEffectId: "occupied",
			remainingTime: 30 * MINUTE_MS,
			exits: [ACTIVITY_EXITS.TOKENS]
		}));

		expect(click.messages).toHaveLength(1);
		expect(componentsOf(click.messages[0])).toEqual([]);
	});

	it("shows no button without an exit to take", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "jailed",
			remainingTime: 30 * MINUTE_MS
		}));

		expect(componentsOf(singleMessage(command.interaction))).toEqual([]);
		expect(command.interaction.collectors).toHaveLength(0);
	});

	it.each(THEMATIC_REFUSALS)("tells its own sentence when %s refuses %s", async (flag, action) => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "drunk",
			remainingTime: 30 * MINUTE_MS,
			affectionRefusal: {
				flag, action
			}
		}));

		const description = embedsOf(singleMessage(command.interaction))[0].description;
		expect(description).not.toContain("Veuillez attendre");
		expect(description?.length).toBeGreaterThan(40);
	});

	it("explains only the refusal and lets the player inspect remedies", async () => {
		const command = fakeCommand("Hero");
		await dispatch(command.context, makePacket(RequirementEffectPacket, {
			currentEffectId: "drunk",
			remainingTime: 30 * MINUTE_MS,
			affectionRefusal: {
				flag: "impairedJudgement", action: "notaryPurchase"
			},
			affectionSheet: {
				affectionId: "drunk",
				endTime: Date.now() + 30 * MINUTE_MS,
				effects: ["impairedJudgement"],
				remedies: [
					{
						remedy: ALTERATION_REMEDIES.SLEEP, source: REMEDY_SOURCES.SLEEP
					}
				]
			}
		}));

		const description = embedsOf(singleMessage(command.interaction))[0].description;
		expect(description).toContain("Le notaire refuse de vous vendre un bien");
		expect(description).toContain("Vous pouvez toujours rembourser une dette.");
		expect(description).toContain("**Ivre**");
		expect(description).not.toContain("en dormant");
		expect(description).toMatch(/Fin <t:\d+:R>/u);
		expect(JSON.stringify(singleMessage(command.interaction).payload)).toContain("Voir les remèdes");
	});
});
