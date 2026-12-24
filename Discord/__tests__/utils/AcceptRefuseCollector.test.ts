import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({
	KeycloakUtils: {
		getKeycloakIdFromDiscordId: vi.fn(), getUserByKeycloakId: vi.fn()
	}
}));
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));
vi.mock("../../src/utils/ErrorUtils", () => ({ sendInteractionNotForYou: vi.fn() }));

import { KeycloakUtils } from "../../../Lib/src/keycloak/KeycloakUtils";
import { RequirementEffectPacket } from "../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorCreationPacket, ReactionCollectorReactPacket, ReactionCollectorRefuseReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { DiscordMQTT } from "../../src/bot/DiscordMQTT";
import { CrowniclesInteraction } from "../../src/messages/CrowniclesInteraction";
import { DiscordCollectorUtils } from "../../src/utils/DiscordCollectorUtils";
import { sendInteractionNotForYou } from "../../src/utils/ErrorUtils";
import {
	clickOn, componentsOf, fakeClick, FakeClick, fakeCommand, FakeCommand, fakeUser, latestCollector, renderedText, sentPackets, setupRendering
} from "../mocks/DiscordRenderHarness";

type Options = Parameters<typeof DiscordCollectorUtils.createAcceptRefuseCollector>[4];

const packet = Object.assign(new ReactionCollectorCreationPacket(), {
	id: "collector",
	endTime: Date.now() + 60_000,
	reactions: [
		{ type: ReactionCollectorRefuseReaction.name, data: {} },
		{ type: ReactionCollectorAcceptReaction.name, data: {} }
	]
});

async function open(options?: Options): Promise<FakeCommand> {
	const command = fakeCommand("Initiator");
	await DiscordCollectorUtils.createAcceptRefuseCollector(command.interaction as unknown as CrowniclesInteraction, "Accept?", packet, command.context, options);
	return command;
}

async function click({ interaction }: FakeCommand, customId: "accept" | "refuse", user = interaction.user): Promise<FakeClick> {
	const buttonClick = fakeClick(user, customId);
	await clickOn(latestCollector(interaction), buttonClick);
	return buttonClick;
}

function sentReactions(): number[] {
	return sentPackets(ReactionCollectorReactPacket).map(({ packet: sent }) => sent.reactionIndex);
}

beforeAll(() => {
	setupRendering();
});

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(KeycloakUtils.getKeycloakIdFromDiscordId).mockResolvedValue({
		isError: false, payload: { keycloakId: "clicker" }
	} as never);
});

describe("createAcceptRefuseCollector", () => {
	it("defers the reply and sends the reaction matching the clicked button", async () => {
		const command = await open();
		const accept = await click(command, "accept");
		await click(command, "refuse");

		expect(accept.deferred).toBe(true);
		expect(sentReactions()).toEqual([1, 0]);
	});

	it("sends the indexes imposed by the caller, the first one included", async () => {
		const command = await open({ indexes: {
			accept: 0, refuse: 7
		} });
		await click(command, "accept");
		await click(command, "refuse");

		expect(sentReactions()).toEqual([0, 7]);
	});

	it("disables the buttons instead of deferring the reply when asked to", async () => {
		const command = await open({ notDeferReply: true });
		const accept = await click(command, "accept");

		const edition = command.interaction.messages.at(-1)!;
		expect(edition.method).toBe("message.edit");
		expect(renderedText(edition)).toContain("Accept?");
		expect(renderedText(edition)).toContain("\"disabled\":true");
		expect(accept.deferred).toBe(false);
		expect(sentReactions()).toEqual([1]);
	});

	it("refuses the click of another player, unless anyone can react", async () => {
		await click(await open(), "accept", fakeUser("Stranger"));
		expect(sendInteractionNotForYou).toHaveBeenCalledOnce();
		expect(sentReactions()).toEqual([]);

		await click(await open({ anyoneCanReact: true }), "accept", fakeUser("Stranger"));
		expect(sendInteractionNotForYou).toHaveBeenCalledOnce();
		expect(sentReactions()).toEqual([1]);
	});

	it("lets the initiator refuse, but not accept, an invitation meant for others", async () => {
		const command = await open({
			acceptedUsersId: [], canInitiatorRefuse: true
		});
		await click(command, "accept");
		expect(sentReactions()).toEqual([]);

		await click(command, "refuse");
		expect(sentReactions()).toEqual([0]);

		await click(await open({ acceptedUsersId: [] }), "refuse");
		expect(sentReactions()).toEqual([0]);
	});

	it("accepts the click of the invited players, skipping the ones who cannot be found", async () => {
		vi.mocked(KeycloakUtils.getUserByKeycloakId).mockImplementation((_config, keycloakId) => Promise.resolve((keycloakId === "unknown"
			? { isError: true }
			: { isError: false, payload: { user: { attributes: { discordId: [fakeUser("Guest").id] } } } }) as never));
		const command = await open({ acceptedUsersId: ["unknown", "guest"] });
		await click(command, "accept", fakeUser("Guest"));
		expect(sentReactions()).toEqual([1]);

		await click(command, "accept");
		expect(sendInteractionNotForYou).toHaveBeenCalledOnce();
		expect(sentReactions()).toEqual([1]);
	});

	it("labels the buttons and greys out the accept one only when asked to", async () => {
		const plain = await open();
		expect(componentsOf(plain.interaction.messages[0]).map(({ label, disabled }) => [label, disabled ?? false])).toEqual([[undefined, false], [undefined, false]]);

		const labelled = await open({
			acceptDisabled: true, labels: {
				accept: "Yes", refuse: "No"
			}
		});
		expect(componentsOf(labelled.interaction.messages[0]).map(({ label, disabled }) => [label, disabled ?? false])).toEqual([["Yes", true], ["No", false]]);
	});

	it("tells a player unknown to the game that they have not started", async () => {
		vi.mocked(KeycloakUtils.getKeycloakIdFromDiscordId).mockResolvedValue({
			isError: false, payload: {}
		} as never);
		const listener = vi.fn();
		vi.spyOn(DiscordMQTT.packetListener, "getListener").mockReturnValueOnce(listener);
		const command = await open();
		const accept = await click(command, "accept");

		expect(listener).toHaveBeenCalledOnce();
		expect(listener.mock.calls[0][1]).toBeInstanceOf(RequirementEffectPacket);
		expect(listener.mock.calls[0][1].currentEffectId).toBe(Effect.NOT_STARTED.id);
		expect(accept.deferred).toBe(false);
		expect(sentReactions()).toEqual([]);
	});
});
