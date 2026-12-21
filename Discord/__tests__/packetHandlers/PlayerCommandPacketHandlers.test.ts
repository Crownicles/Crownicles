import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/commands/player/DailyBonusCommandPacketHandlers";
import "../../src/packetHandlers/handlers/commands/player/DrinkCommandPacketHandlers";
import "../../src/packetHandlers/handlers/commands/player/RarityCommandPacketHandlers";
import "../../src/packetHandlers/handlers/commands/player/BlessingCommandPacketHandlers";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandDailyBonusInCooldown, CommandDailyBonusPacketRes
} from "../../../Lib/src/packets/commands/CommandDailyBonusPacket";
import { CommandDrinkPacketRes } from "../../../Lib/src/packets/commands/CommandDrinkPacket";
import { CommandRarityPacketRes } from "../../../Lib/src/packets/commands/CommandRarityPacket";
import { CommandBlessingPacketRes } from "../../../Lib/src/packets/commands/CommandBlessingPacket";
import {
	ItemCategory, ItemNature
} from "../../../Lib/src/constants/ItemConstants";
import { COOKED_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";
import { LANGUAGE } from "../../../Lib/src/Language";
import { ReactionCollectorDrink } from "../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import { drinkAcceptCollector } from "../../src/commands/player/DrinkCommand";
import { asMinutes } from "../../../Lib/src/utils/TimeUtils";
import { BlessingType } from "../../../Lib/src/constants/BlessingConstants";
import {
	componentsOf, dispatch, embedsOf, ERROR_COLOR, fakeCommand, setupRendering, RenderedEmbed, singleMessage, supportItem
} from "../mocks/DiscordRenderHarness";
import { knownPlayers } from "../mocks/DiscordRenderMocks";

/**
 * Dispatch a packet answering a new command and return the single embed displayed
 */
async function renderEmbed(packet: CrowniclesPacket, userName = "Player"): Promise<RenderedEmbed> {
	const {
		interaction, context
	} = fakeCommand(userName);
	await dispatch(context, packet);
	const embeds = embedsOf(singleMessage(interaction));
	expect(embeds).toHaveLength(1);
	return embeds[0];
}

beforeAll(() => {
	setupRendering();
});

describe("daily bonus packets", () => {
	it("shows the money from the object and the rounded blessing in the same daily reply", async () => {
		const embed = await renderEmbed(makePacket(CommandDailyBonusPacketRes, {
			value: 17, itemNature: ItemNature.MONEY, moneyBlessingBonus: 2
		}));
		expect(embed.description).toContain("**15**");
		expect(embed.description).toContain("**Bourse dorée** : vous gagnez **2 ");
		expect(embed.description).not.toContain("**17**");
	});

	it("displays the health won by the daily object", async () => {
		const embed = await renderEmbed(makePacket(CommandDailyBonusPacketRes, {
			value: 42,
			itemNature: ItemNature.HEALTH
		}), "Alice");

		expect(embed.author?.name).toContain("Alice");
		expect(embed.description).toContain("**42**");
	});

	it("displays a time speedup as a duration rather than a raw number of minutes", async () => {
		const embed = await renderEmbed(makePacket(CommandDailyBonusPacketRes, {
			value: 90,
			itemNature: ItemNature.TIME_SPEEDUP
		}));

		expect(embed.description).not.toContain("**90**");
		expect(embed.description).toMatch(/1\s*h/);
	});

	it("tells when the next daily object is available", async () => {
		const embed = await renderEmbed(makePacket(CommandDailyBonusInCooldown, {
			lastDailyTimestamp: Date.now(),
			timeBetweenDailies: 22
		}));

		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.description).toContain("22 heures");
	});
});

describe("drink packets", () => {
	const balm = {
		...supportItem(ItemCategory.POTION, 102, ItemNature.REMEDY), remedy: COOKED_REMEDIES.HEALING_BALM
	};

	it.each(LANGUAGE.LANGUAGES)("shows the two distinct balm doses before spending them in %s", async lng => {
		const { interaction, context } = fakeCommand("Hero", lng);
		const packet = new ReactionCollectorDrink([
			{ potion: balm, cure: { doses: 1, affectionId: "injured", remainingAffectionId: "hurt" } },
			{ potion: balm, cure: { doses: 2, affectionId: "injured" } }
		]).creationPacket("dose-choice", Date.now() + 60000);
		await drinkAcceptCollector(context, packet);
		const options = componentsOf(singleMessage(interaction))[0].options;
		expect(options?.[0].label).toContain("1");
		expect(options?.[1].label).toContain("2");
		expect(options?.[0].description).not.toEqual(options?.[1].description);
		for (const option of options?.slice(0, 2) ?? []) {
			expect(option.description?.length).toBeLessThanOrEqual(100);
		}
		if (lng === LANGUAGE.FRENCH) {
			expect(options?.[0].description).toBe("Gravement blessé → il reste Blessé");
			expect(options?.[1].description).toBe("Gravement blessé → guérison complète");
		}
	});

	it("shows the remaining condition when the player has a single useful remedy", async () => {
		const { interaction, context } = fakeCommand("Hero");
		await drinkAcceptCollector(context, new ReactionCollectorDrink([{
			potion: { ...supportItem(ItemCategory.POTION, 100, ItemNature.REMEDY), remedy: COOKED_REMEDIES.HOT_SOUP },
			cure: { doses: 1, affectionId: "feverish", remainingAffectionId: "sick" }
		}]).creationPacket("soup", Date.now() + 60000));
		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.description).toContain("Soupe chaude · 1 dose");
		expect(embed.description).toContain("Fiévreux → il reste Malade");
	});

	it("combines a reduced heal and its timer without repeating the affection or mission trigger", async () => {
		const endTime = Date.now() + 3_600_000;
		const embed = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			value: 27,
			itemNature: ItemNature.HEALTH,
			healthAffectionShare: { affectionId: "sick", nominal: 53 },
			relief: { id: "sick", endTime, minutesSaved: asMinutes(53), pendingTrigger: "eventEnd" }
		}));
		expect(embed.description?.split("\n")).toEqual([
			expect.stringContaining("Vie gagnée : **27** au lieu de **53**, car vous êtes 🤢 **Malade**."),
			expect.stringMatching(/Durée réduite de \*\*53\sminutes\*\* · Fin <t:\d+:R>$/u)
		]);
	});

	it("distinguishes a complete cure from a timer that still waits for the next event", async () => {
		const base = { id: "infectedWound", minutesSaved: asMinutes(20) };
		const packet = {
			value: 27, itemNature: ItemNature.HEALTH,
			healthAffectionShare: { affectionId: base.id, nominal: 53 }
		};
		const finished = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			...packet, relief: { ...base, ended: true }
		}));
		expect(finished.description).toContain("car vous avez une");
		expect(finished.description).toContain("Guérison complète");
		expect(finished.description).not.toContain("<t:");
		const pending = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			...packet, relief: { ...base, endTime: Date.now() - 1000, pendingTrigger: "eventEnd" }
		}));
		expect(pending.description).toContain("fin du prochain évènement");
		expect(pending.description).not.toContain("Guérison complète");
		expect(pending.description).not.toContain("<t:");
	});

	it("shows a shorter injury even when no HP can be restored", async () => {
		const endTime = Date.now() + 3_600_000;
		const embed = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			value: 0,
			itemNature: ItemNature.HEALTH,
			relief: { id: "injured", endTime, minutesSaved: asMinutes(30), pendingTrigger: "eventEnd" }
		}));
		expect(embed.description).toMatch(/Durée réduite de \*\*30\smin/u);
		expect(embed.description).toContain("Gravement blessé");
		expect(embed.description).toContain(`<t:${Math.floor(endTime / 1000)}:R>`);
		expect(embed.description).not.toContain("prochain événement");
		expect(embed.description).not.toContain("pas très efficace");
	});

	it("displays the effect of the potion", async () => {
		const embed = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			value: 30,
			itemNature: ItemNature.ENERGY
		}), "Bob");

		expect(embed.author?.name).toContain("Bob");
		expect(embed.description).toContain("30");
	});

	it("displays a potion without effect with its own sentence", async () => {
		const withEffect = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			value: 30,
			itemNature: ItemNature.ENERGY
		}));
		const withoutEffect = await renderEmbed(makePacket(CommandDrinkPacketRes, {
			value: 0,
			itemNature: ItemNature.NONE
		}));

		expect(withoutEffect.description).not.toBe(withEffect.description);
		expect(withoutEffect.description).not.toContain("**0**");
	});
});

describe("rarity packet", () => {
	it("lists every rarity, the first one being described instead of given a percentage", async () => {
		const embed = await renderEmbed(makePacket(CommandRarityPacketRes, {
			rarities: [0, 40.5, 25, 10]
		}));

		const lines = embed.description?.split("\n") ?? [];
		expect(lines).toHaveLength(4);
		expect(lines[0]).not.toContain("%");
		expect(lines[1]).toContain("40.5%");
		expect(lines[3]).toContain("10%");
	});
});

describe("blessing packet", () => {
	const collecting = {
		activeBlessingType: BlessingType.NONE,
		poolAmount: 1200,
		poolThreshold: 5000,
		poolExpiresAt: Date.now() + 3_600_000,
		topContributorAmount: 0,
		totalContributors: 0
	};

	it("shows the pool progress while collecting", async () => {
		const embed = await renderEmbed(makePacket(CommandBlessingPacketRes, collecting));

		expect(embed.description).toMatch(/1[\s\u202f]?200/);
		expect(embed.description).toMatch(/5[\s\u202f]?000/);
	});

	it("adds the top contributor below the pool progress once somebody gave", async () => {
		knownPlayers.set("generous-keycloak-id", "Generous");
		const embed = await renderEmbed(makePacket(CommandBlessingPacketRes, {
			...collecting,
			topContributorKeycloakId: "generous-keycloak-id",
			topContributorAmount: 800,
			totalContributors: 3
		}));

		const withoutContributors = await renderEmbed(makePacket(CommandBlessingPacketRes, collecting));
		expect(embed.description?.startsWith(`${withoutContributors.description}\n\n`)).toBe(true);
		expect(embed.description).toContain("Generous");
		expect(embed.description).toContain("800");
	});

	it("shows the active blessing, with its own title, and who triggered it", async () => {
		knownPlayers.set("trigger-keycloak-id", "Trigger");
		const collectingEmbed = await renderEmbed(makePacket(CommandBlessingPacketRes, collecting));
		const embed = await renderEmbed(makePacket(CommandBlessingPacketRes, {
			...collecting,
			activeBlessingType: BlessingType.MONEY_BOOST,
			blessingEndAt: Date.now() + 3_600_000,
			lastTriggeredByKeycloakId: "trigger-keycloak-id"
		}));

		expect(embed.description).toContain("Trigger");
		expect(embed.author?.name).not.toBe(collectingEmbed.author?.name);
	});
});
