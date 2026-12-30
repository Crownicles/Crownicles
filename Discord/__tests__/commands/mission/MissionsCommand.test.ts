import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APIContainerComponent, ButtonStyle, ComponentType, ContainerBuilder, MessageFlags
} from "discord.js";

vi.mock("../../../src/bot/CrowniclesShard", async () => (await import("../../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../../mocks/DiscordRenderMocks")).keycloakUtilsMock);

import { handleCommandMissionsPacketRes } from "../../../src/commands/mission/MissionsCommand";
import { DiscordCache } from "../../../src/bot/DiscordCache";
import { DiscordConstants } from "../../../src/DiscordConstants";
import { CrowniclesInteraction } from "../../../src/messages/CrowniclesInteraction";
import {
	knownPlayers, shardMock
} from "../../mocks/DiscordRenderMocks";
import { everyQuest } from "../../mocks/QuestFixtures";
import { LANGUAGE } from "../../../../Lib/src/Language";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandMissionsPacketRes } from "../../../../Lib/src/packets/commands/CommandMissionsPacket";
import { MissionType } from "../../../../Lib/src/types/CompletedMission";
import { QuestProgress } from "../../../../Lib/src/types/QuestProgress";

const PLAYER_ID = "player";

type SentMessage = {
	components: ContainerBuilder[];
	flags?: MessageFlags;
	allowedMentions?: { parse: string[] };
};

type DisplayedButton = {
	customId: string;
	isDisabled: boolean;
};

type CollectorOptions = {
	filter: (interaction: { customId: string; user: { id: string } }) => boolean;
};

type MissionsMessage = {
	sent: SentMessage;
	click: (customId: string) => Promise<ContainerBuilder>;
	expire: () => Promise<ContainerBuilder>;
	canClick: (customId: string) => boolean;
};

function getText(container: ContainerBuilder): string {
	return JSON.stringify(container.toJSON());
}

function getButtons(container: ContainerBuilder): DisplayedButton[] {
	return (container.toJSON() as APIContainerComponent).components.flatMap(component => {
		if (component.type === ComponentType.ActionRow) {
			return component.components;
		}
		return component.type === ComponentType.Section ? [component.accessory] : [];
	}).flatMap(button => button.type === ComponentType.Button && button.style === ButtonStyle.Secondary
		? [
			{
				customId: button.custom_id, isDisabled: button.disabled ?? false
			}
		]
		: []);
}

/**
 * Discord counts every component of a message, the nested ones included
 */
function countComponents(component: unknown): number {
	if (Array.isArray(component)) {
		return component.reduce<number>((sum, child) => sum + countComponents(child), 0);
	}
	const {
		components, accessory
	} = component as { components?: unknown[]; accessory?: unknown };
	return 1 + countComponents(components ?? []) + (accessory ? 1 : 0);
}

/**
 * Display the missions of a player with the given quests
 */
async function showMissions(quests: QuestProgress[]): Promise<MissionsMessage> {
	const listeners: Record<string, (interaction?: unknown) => Promise<void>> = {};
	let options: CollectorOptions | undefined;
	const edit = vi.fn((_message: SentMessage) => Promise.resolve());
	const replyWithMessage = vi.fn((_message: SentMessage) => Promise.resolve({
		createMessageComponentCollector: (collectorOptions: CollectorOptions): unknown => {
			options = collectorOptions;
			return {
				on: (event: string, listener: () => Promise<void>): void => {
					listeners[event] = listener;
				}
			};
		},
		edit
	}));
	vi.spyOn(DiscordCache, "getInteraction").mockReturnValue({
		userLanguage: LANGUAGE.FRENCH,
		user: { id: PLAYER_ID },
		replyWithMessage
	} as unknown as CrowniclesInteraction);

	await handleCommandMissionsPacketRes(makePacket(CommandMissionsPacketRes, {
		keycloakId: PLAYER_ID,
		missions: [
			{
				missionId: "commandReport",
				missionType: MissionType.DAILY,
				missionVariant: 0,
				missionObjective: 2,
				numberDone: 1
			}
		],
		campaignProgression: 0,
		maxCampaignNumber: 150,
		maxSideMissionSlots: 1,
		kingChallenge: {
			weeklyScore: 0, tier: 0, thresholds: [100], nextResetDate: 0 as never
		},
		quests
	}), { discord: { interaction: "interaction" } } as PacketContext);

	return {
		sent: replyWithMessage.mock.calls[0][0],
		click: async customId => {
			const update = vi.fn((_message: SentMessage) => Promise.resolve());
			await listeners.collect({
				customId, update
			});
			return update.mock.calls[0][0].components[0];
		},
		expire: async () => {
			await listeners.end();
			return edit.mock.calls[0][0].components[0];
		},
		canClick: customId => options!.filter({
			customId, user: { id: PLAYER_ID }
		})
	};
}

describe("Missions command", () => {
	beforeEach(() => {
		knownPlayers.set(PLAYER_ID, "Joueur");
		shardMock.crowniclesClient.users.cache.set("0", { displayName: "<@1234>" });
	});

	it("never notifies a player whose name is a mention", async () => {
		const { sent } = await showMissions([]);
		expect(sent.flags).toBe(MessageFlags.IsComponentsV2);
		expect(sent.allowedMentions).toEqual({ parse: [] });
		expect(getText(sent.components[0])).toContain("### Missions de <@1234>");
	});

	it("opens the details of a quest from the quests page, then goes back", async () => {
		const message = await showMissions(everyQuest);
		const questsPage = await message.click("missions_tab_quests");
		expect(getButtons(questsPage).filter(button => button.customId.includes("questDetails"))).toHaveLength(everyQuest.length);
		expect(getText(questsPage)).not.toContain("Un jardinier itinérant");

		const detailsPage = await message.click(`missions_quests_questDetails_${QUEST_IDS.SEEDS}`);
		expect(getText(detailsPage)).toContain("Un jardinier itinérant");
		expect(getButtons(detailsPage).map(button => button.customId)).toContain("missions_quests_quests");

		expect(getText(await message.click("missions_quests_quests"))).toBe(getText(questsPage));
	});

	it("puts the quests the closest to their completion first", async () => {
		const message = await showMissions([
			{
				questId: QUEST_IDS.SEEDS, stepsDone: 1
			},
			{
				questId: QUEST_IDS.SEALED_LETTER, stepsDone: 5
			}
		]);
		expect(getButtons(await message.click("missions_tab_quests")).map(button => button.customId).slice(0, 2)).toEqual([
			`missions_quests_questDetails_${QUEST_IDS.SEALED_LETTER}`,
			`missions_quests_questDetails_${QUEST_IDS.SEEDS}`
		]);
	});

	it("only offers the completed quests once there is one, without any details page", async () => {
		const completedButton = "missions_quests_completedQuests";
		const withoutCompleted = await showMissions(everyQuest);
		expect(getButtons(await withoutCompleted.click("missions_tab_quests")).map(button => button.customId)).not.toContain(completedButton);

		const message = await showMissions([
			{
				questId: QUEST_IDS.SEEDS, stepsDone: 10
			}
		]);
		expect(getButtons(await message.click("missions_tab_quests")).map(button => button.customId)).toContain(completedButton);
		expect(getText(await message.click(completedButton))).toContain("Les graines du jardinier");
		expect(message.canClick(completedButton)).toBe(true);
		expect(message.canClick(`missions_quests_questDetails_${QUEST_IDS.SEEDS}`)).toBe(false);
	});

	it("keeps the displayed page with every button disabled once the time is over", async () => {
		const message = await showMissions(everyQuest);
		await message.click("missions_tab_quests");
		const expired = await message.expire();
		expect(getText(expired)).toContain("Les graines du jardinier");
		expect(getButtons(expired).every(button => button.isDisabled)).toBe(true);
	});

	it("fits the components of a message with every quest ongoing, leaving room for the completed quests", async () => {
		const completedQuestsRow = 2;
		const page = (await (await showMissions(everyQuest)).click("missions_tab_quests")).toJSON();
		expect(countComponents(page) + completedQuestsRow).toBeLessThanOrEqual(DiscordConstants.MAX_MESSAGE_COMPONENTS);
	});
});
