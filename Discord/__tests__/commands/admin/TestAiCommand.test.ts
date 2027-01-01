import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bot/CrowniclesShard", async () => (await import("../../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import "../../../src/packetHandlers/handlers/commands/admin/TestAiCommandPacketHandlers";
import { commandInfo } from "../../../src/commands/admin/TestAiCommand";
import { PacketUtils } from "../../../src/utils/PacketUtils";
import { CrowniclesInteraction } from "../../../src/messages/CrowniclesInteraction";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiOpusPacketRes, CommandTestAiRefusePacketRes
} from "../../../../Lib/src/packets/commands/CommandTestAiPacket";
import { ReactionCollectorReactPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ReactionCollectorTestAi, ReactionCollectorTestAiAskOpusReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorTestAi";
import {
	TestAiConstants, TestAiOrigin
} from "../../../../Lib/src/constants/TestAiConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	clickOn, collectorPacket, componentsOf, dispatch, embedsOf, ERROR_COLOR, fakeClick, FakeCommand, fakeCommand, lastMessage,
	renderedText, sentPackets, setupRendering, singleMessage
} from "../../mocks/DiscordRenderHarness";

beforeAll(() => {
	setupRendering();
});

beforeEach(() => {
	vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
});

const RESULT = {
	command: "playerlevel 50", message: "Niveau 50 !", isError: false
};

async function openConfirmation(affectsEveryone = false, origin: TestAiOrigin = TestAiConstants.ORIGINS.REQUEST): Promise<FakeCommand> {
	const command = fakeCommand();
	await dispatch(command.context, collectorPacket(new ReactionCollectorTestAi({
		commands: ["playerlevel 50", "stopcurrenttravel"], explanation: "Niveau 50 et trajet fini.", affectsEveryone, origin, cost: 0.0345, remainingBudget: 4.2
	}), undefined, origin === TestAiConstants.ORIGINS.REQUEST));
	return command;
}

describe("/ai", () => {
	it("is a command with a required text, sent to Core", async () => {
		const builder = commandInfo.slashCommandBuilder.toJSON();
		expect(builder.name).toBe("ai");
		expect(builder.options).toMatchObject([{
			name: "request", required: true, max_length: TestAiConstants.MAX_REQUEST_LENGTH
		}]);

		const deferReply = vi.fn();
		const packet = await commandInfo.getPacket({
			options: { get: () => ({ value: "lvl 50" }) }, deferReply
		} as unknown as CrowniclesInteraction, {} as KeycloakUser);
		expect(packet).toMatchObject({ request: "lvl 50" });
		expect(deferReply).toHaveBeenCalledOnce();
	});

	it("shows every command before anything runs", async () => {
		const { interaction } = await openConfirmation();

		const message = singleMessage(interaction);
		const [embed] = embedsOf(message);
		expect(embed.description).toContain("Niveau 50 et trajet fini.");
		expect(embed.description).toContain("playerlevel 50\nstopcurrenttravel");
		expect(embed.fields ?? []).toEqual([]);
		expect(embed.footer?.text).toBe("Coût : 0,035 $. Il vous reste 4,20 $ ce mois-ci.");
		expect(componentsOf(message)).toHaveLength(3);
		expect(sentPackets()).toEqual([]);
	});

	it("shows a fix in a new message, leaving the first suggestion in place", async () => {
		const { interaction } = await openConfirmation(false, TestAiConstants.ORIGINS.FIX);

		const message = singleMessage(interaction);
		expect(message.method).toBe("channel.send");
		expect(embedsOf(message)[0].author?.name).toContain("correction proposée");
	});

	it("does not offer to ask Opus again for its own suggestion", async () => {
		const { interaction } = await openConfirmation(false, TestAiConstants.ORIGINS.OPUS);

		const message = singleMessage(interaction);
		expect(embedsOf(message)[0].author?.name).toContain("proposées par Opus");
		expect(componentsOf(message)).toHaveLength(2);
	});

	it("tells in a new message that no fix was found", async () => {
		const command = fakeCommand();
		await dispatch(command.context, makePacket(CommandTestAiErrorPacketRes, {
			error: TestAiConstants.ERRORS.NO_FIX, details: "Inventaire plein", origin: TestAiConstants.ORIGINS.FIX
		}));

		const message = singleMessage(command.interaction);
		expect(message.method).toBe("channel.send");
		expect(embedsOf(message)[0].description).toContain("Inventaire plein");
	});

	it("warns when a command affects every player", async () => {
		const { interaction } = await openConfirmation(true);

		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.fields?.[0].value).toContain("tous les joueurs");
	});

	it.each<[string, number, CrowniclesPacket, string]>([
		["accept", 0, makePacket(CommandTestAiAcceptPacketRes, { results: [RESULT, RESULT] }), "2 commandes test lancées."],
		["refuse", 1, makePacket(CommandTestAiRefusePacketRes, {}), "Aucune commande test n'a été exécutée."],
		[ReactionCollectorTestAiAskOpusReaction.name, 2, makePacket(CommandTestAiOpusPacketRes, {}), "Opus prépare une autre proposition"]
	])("sends the %s click to Core and shows the outcome", async (customId, reactionIndex, answer, expected) => {
		const { interaction } = await openConfirmation();
		const click = fakeClick(interaction.user, customId);
		await clickOn(interaction.collectors[0], click);

		const [reaction] = sentPackets(ReactionCollectorReactPacket);
		expect(reaction.packet.reactionIndex).toBe(reactionIndex);
		await dispatch(reaction.context, answer);
		expect(renderedText(lastMessage(click))).toContain(expected);
	});

	it("shows many results in one message, the failures first", async () => {
		const command = await openConfirmation();
		const click = fakeClick(command.interaction.user, "accept");
		await clickOn(command.interaction.collectors[0], click);
		const [reaction] = sentPackets(ReactionCollectorReactPacket);
		await dispatch(reaction.context, makePacket(CommandTestAiAcceptPacketRes, {
			results: [...Array.from({ length: 90 }, () => ({
				...RESULT, message: "x".repeat(500)
			})), {
				command: "giveitem 0 1", message: "Inventaire plein", isError: true
			}]
		}));

		const description = embedsOf(lastMessage(click))[0].description ?? "";
		expect(description.length).toBeLessThanOrEqual(4096);
		expect(description.split("\n")[0]).toContain("Inventaire plein");
		expect(description).toMatch(/autres résultats\.$/u);
	});

	it("shows nothing more when the confirmation expires without a click", async () => {
		const command = await openConfirmation();
		await dispatch(command.context, makePacket(CommandTestAiRefusePacketRes, {}));

		expect(command.interaction.messages).toHaveLength(1);
	});

	it.each(Object.values(TestAiConstants.ERRORS))("explains the %s error", async error => {
		const command = fakeCommand();
		await dispatch(command.context, makePacket(CommandTestAiErrorPacketRes, {
			error, details: "détail", origin: TestAiConstants.ORIGINS.REQUEST
		}));

		expect(embedsOf(singleMessage(command.interaction))[0].color).toBe(ERROR_COLOR);
	});
});
