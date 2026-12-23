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
	createReinforceSailCollector, handleReinforceSailAccept
} from "../../../src/commands/player/report/reinforceSail/ReinforceSailHandlers";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorReinforceSail, ReactionCollectorReinforceSailPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { SAIL_DAMAGES } from "../../../../Lib/src/constants/SailConstants";
import { LANGUAGE } from "../../../../Lib/src/Language";

const context = {
	keycloakId: "keycloak",
	discord: {
		user: "user",
		channel: "channel",
		interaction: "report-interaction",
		language: "fr",
		shardId: 0,
		buttonInteraction: "click"
	}
} as PacketContext;

function useInteraction(userLanguage: string): ReturnType<typeof vi.fn> {
	const followUp = vi.fn().mockResolvedValue(null);
	vi.mocked(DiscordCache.getInteraction).mockReturnValue({
		userLanguage,
		user: {
			id: "user",
			displayName: "Tester",
			displayAvatarURL: (): string => "https://example.com/avatar.png"
		},
		followUp
	} as never);
	return followUp;
}

function offer(damage: typeof SAIL_DAMAGES[number]): ReactionCollectorReinforceSailPacket {
	return new ReactionCollectorReinforceSail(damage, [
		{
			materialId: 25, quantity: 1
		}, {
			materialId: 37, quantity: 1
		}
	]).creationPacket("id", Date.now() + 60_000, false);
}

describe("reinforce sail", () => {
	beforeEach(() => {
		publish.mockClear();
		vi.mocked(DiscordCache.getButtonInteraction).mockReset();
	});

	it("tells the damage and lists the materials asked", async () => {
		const followUp = useInteraction("fr");
		await createReinforceSailCollector(context, offer("seam"));

		const { description } = followUp.mock.calls[0][0].embeds[0].data;
		expect(description).toContain("une couture qui lâche");
		expect(description).toContain("Coton x**1**\n");
		expect(description).toContain("Fil de lin x**1**");
	});

	it.each(LANGUAGE.LANGUAGES.flatMap(language => SAIL_DAMAGES.map(damage => [language, damage] as const)))("has its texts in %s for %s", async (language, damage) => {
		const followUp = useInteraction(language);
		vi.mocked(DiscordCache.getButtonInteraction).mockReturnValue(null);
		await createReinforceSailCollector(context, offer(damage));
		await handleReinforceSailAccept({ damage }, context);

		for (const [{ embeds: [embed] }] of followUp.mock.calls) {
			expect(embed.data.description).toContain(" ");
			expect(embed.data.description).not.toMatch(/reinforceSail|\{\{|undefined/u);
		}
		expect(followUp).toHaveBeenCalledTimes(2);
	});

	it("replaces the offer with the reinforced sail, then requests the report", async () => {
		useInteraction("fr");
		const click = {
			id: "click", message: { edit: vi.fn() }
		};
		vi.mocked(DiscordCache.getButtonInteraction).mockReturnValue(click as never);

		await handleReinforceSailAccept({ damage: "oldPatch" }, context);

		expect(click.message.edit.mock.calls[0][0].embeds[0].data.description).toContain("Morgat a cessé de les compter");
		expect(JSON.parse(publish.mock.calls[0][1]).packet.name).toBe("CommandReportPacketReq");
	});
});
