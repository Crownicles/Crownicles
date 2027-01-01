import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import {
	InteractionCollector, InteractionCollectorOptions, Message, StringSelectMenuInteraction
} from "discord.js";
import "../../src/packetHandlers/handlers/commands/guild/GuildRecruitmentPacketHandlers";
import { commandInfo as guildJoinCommand } from "../../src/commands/guild/GuildJoinCommand";
import { commandInfo as guildRecruitmentCommand } from "../../src/commands/guild/GuildRecruitmentCommand";
import { ICommand } from "../../src/commands/ICommand";
import { PacketUtils } from "../../src/utils/PacketUtils";
import {
	CommandGuildJoinErrorPacket,
	CommandGuildJoinPacketReq,
	CommandGuildJoinPacketRes,
	CommandGuildRecruitmentErrorPacket,
	CommandGuildRecruitmentListPacketReq,
	CommandGuildRecruitmentListPacketRes,
	CommandGuildRecruitmentPacketReq,
	CommandGuildRecruitmentPacketRes
} from "../../../Lib/src/packets/commands/CommandGuildRecruitmentPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../Lib/src/packets/CrowniclesPacket";
import {
	GUILD_JOIN_ERRORS, GUILD_RECRUITMENT_ERRORS, RecruitingGuild
} from "../../../Lib/src/types/GuildRecruitment";
import { GuildRecruitmentConstants } from "../../../Lib/src/constants/GuildRecruitmentConstants";
import { Constants } from "../../../Lib/src/constants/Constants";
import {
	componentsOf, dispatch, embedsOf, ERROR_COLOR, FakeClick, fakeClick, FakeCommand, fakeCommand, FakeUser, fakeUser, lastMessage, sentPackets, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";

type CommandOption = {
	name: string;
	required?: boolean;
	choices?: {
		name: string; name_localizations?: { fr?: string }; value: string | number;
	}[];
};

const JOINABLE: RecruitingGuild = {
	id: 12, name: "Les Braves", level: 34, memberCount: 3, minScore: 2_500
};

const FULL: RecruitingGuild = {
	id: 13, name: "Les Serrés", level: 50, memberCount: 6, minScore: 0, blocker: GUILD_JOIN_ERRORS.FULL
};

const TOO_DEMANDING: RecruitingGuild = {
	id: 14, name: "Les Élites", level: 90, memberCount: 2, minScore: 100_000, blocker: GUILD_JOIN_ERRORS.MIN_SCORE
};

function optionsOf(command: ICommand): CommandOption[] {
	return (command.slashCommandBuilder.toJSON().options ?? []) as CommandOption[];
}

/** The packet sent to Core when the player fills the given options, by the name Discord registered them under. */
function packetOf(command: ICommand, filled: Record<string, string | number> = {}): unknown {
	const interaction = {
		options: { get: (name: string): { value: string | number } | null => (name in filled ? { value: filled[name] } : null) }
	};
	return command.getPacket(interaction as never, {} as never);
}

/** What the player reads when the interaction of the command is no longer known by the front-end. */
async function dispatchAfterExpiry(packet: CrowniclesPacket): Promise<FakeCommand> {
	const command = fakeCommand();
	await dispatch({
		...command.context,
		discord: {
			...command.discord, interaction: "expired-interaction"
		}
	}, packet);
	return command;
}

type MenuCollector = InteractionCollector<StringSelectMenuInteraction>;

type GuildMenu = {
	command: FakeCommand;
	collector: MenuCollector;

	/** Selects a guild in the menu, through the collector discord.js runs in production. */
	select: (user: FakeUser, guildId: number) => Promise<FakeClick>;
};

/** Displays the guild list on a message whose component collectors are the real ones of discord.js. */
async function displayGuilds(guilds: RecruitingGuild[]): Promise<GuildMenu> {
	const command = fakeCommand();
	const { respond } = command.interaction;
	const location = {
		channelId: "channel-id", guildId: "guild-id"
	};
	let displayed: Message | undefined;
	let collector: MenuCollector | undefined;
	command.interaction.respond = async (payload): Promise<Message> => {
		const message = Object.assign(await respond(payload), location);
		displayed = Object.assign(message, {
			createMessageComponentCollector: (options: InteractionCollectorOptions<StringSelectMenuInteraction>): MenuCollector => {
				collector = new InteractionCollector(message.client, {
					...options, message
				});
				return collector;
			}
		}) as unknown as Message;
		return displayed;
	};
	await dispatch(command.context, makePacket(CommandGuildRecruitmentListPacketRes, {
		guilds, playerScore: 12_500
	}));
	const menu = componentsOf(command.interaction.messages[0])[0];
	return {
		command,
		collector: collector!,
		select: async (user, guildId): Promise<FakeClick> => {
			const click = Object.assign(fakeClick(user, menu.custom_id!, [String(guildId)]), {
				...location, message: displayed
			}) as unknown as FakeClick;
			displayed!.client.emit("interactionCreate", click as never);
			await new Promise(resolve => setTimeout(resolve, 0));
			return click;
		}
	};
}

function expectMenuDisabled(command: FakeCommand): void {
	const message = lastMessage(command.interaction);
	expect(message.method).toBe("message.edit");
	expect(componentsOf(message)[0].disabled).toBe(true);
}

beforeAll(() => {
	setupRendering();
});

beforeEach(() => {
	vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
});

describe("/guildjoin request", () => {
	it("asks for suggestions when no name is given", () => {
		const packet = packetOf(guildJoinCommand);

		expect(packet).toBeInstanceOf(CommandGuildRecruitmentListPacketReq);
		expect(packet).toEqual({});
	});

	it("searches the name typed in the registered option, which stays optional", () => {
		const [option] = optionsOf(guildJoinCommand);

		expect(option.required).toBe(false);
		expect(packetOf(guildJoinCommand, { [option.name]: "brav" })).toEqual({ search: "brav" });
	});
});

describe("recruiting guilds list", () => {
	it("introduces the suggestions with the score of the player and the conditions of each guild", async () => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentListPacketRes, {
			guilds: [JOINABLE], playerScore: 12_500
		}));

		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.author?.name).toContain("Guildes qui recrutent");
		expect(embed.description).toMatch(/vos \*\*12\s500\*\*/u);
		expect(embed.description).toMatch(/\*\*Les Braves\*\* · Niv\. 34 · 3\/6 membres · minimum 2\s500/u);
	});

	it("only offers to join the guilds open to the player, and says why the others are not", async () => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentListPacketRes, {
			guilds: [FULL, JOINABLE, TOO_DEMANDING], search: "Les", playerScore: 12_500
		}));

		const message = singleMessage(interaction);
		const [embed] = embedsOf(message);
		const [full, joinable, tooDemanding] = embed.description!.split("\n\n").slice(1);
		expect(embed.description).toContain("dont le nom contient **Les**");
		expect(full).toContain("La guilde est complète");
		expect(joinable).not.toContain("\n");
		expect(tooDemanding).toContain("Votre score est encore trop bas");
		expect(componentsOf(message)[0].options).toEqual([
			{
				label: "Les Braves", value: "12", description: "Niv. 34 · 3/6 membres"
			}
		]);
	});

	it("shows no menu when none of the found guilds can be joined", async () => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentListPacketRes, {
			guilds: [FULL], search: "Serrés", playerScore: 0
		}));

		const message = singleMessage(interaction);
		expect(componentsOf(message)).toEqual([]);
		expect(embedsOf(message)[0].description).toContain("Les Serrés");
	});

	it.each([
		["no guild fits the player", undefined, "Aucune guilde ne recrute"],
		["no name matches the search", "xyz", "un nom contenant **xyz**"]
	])("explains that the list is empty because %s", async (_reason, search, explanation) => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentListPacketRes, {
			guilds: [], playerScore: 10, ...search ? { search } : {}
		}));

		const message = singleMessage(interaction);
		expect(embedsOf(message)[0].description).toContain(explanation);
		expect(componentsOf(message)).toEqual([]);
	});

	it("displays nothing once the interaction is forgotten", async () => {
		const { interaction } = await dispatchAfterExpiry(makePacket(CommandGuildRecruitmentListPacketRes, {
			guilds: [JOINABLE], playerScore: 0
		}));

		expect(interaction.messages).toEqual([]);
	});
});

describe("guild choice", () => {
	it("asks Core to join the selected guild, then closes the menu", async () => {
		const {
			command, select
		} = await displayGuilds([
			JOINABLE, {
				...JOINABLE, id: 27, name: "Les Vaillants"
			}
		]);
		const click = await select(command.interaction.user, 27);

		expect(click.deferred).toBe(true);
		expect(sentPackets(CommandGuildJoinPacketReq)).toEqual([
			{
				context: command.context, packet: expect.objectContaining({ guildId: 27 })
			}
		]);
		expectMenuDisabled(command);
	});

	it("tells another user that the menu is not theirs, without joining anything", async () => {
		const { select } = await displayGuilds([JOINABLE]);
		const click = await select(fakeUser("Stranger"), JOINABLE.id);

		const [embed] = embedsOf(singleMessage(click));
		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.author?.name).toContain("Stranger");
		expect(sentPackets()).toEqual([]);
	});

	it("still lets the player choose after another user touched the menu", async () => {
		const {
			command, select
		} = await displayGuilds([JOINABLE]);
		await select(fakeUser("Stranger"), JOINABLE.id);
		await select(command.interaction.user, JOINABLE.id);

		expect(sentPackets(CommandGuildJoinPacketReq)).toHaveLength(1);
	});

	it("disables the menu when the player lets it expire", async () => {
		const {
			command, collector, select
		} = await displayGuilds([JOINABLE]);
		expect(collector.options.time).toBe(Constants.MESSAGES.COLLECTOR_TIME);

		// What discord.js does at the end of that time, through node:timers that the fake timers cannot reach
		collector.stop("time");
		expectMenuDisabled(command);

		await select(command.interaction.user, JOINABLE.id);
		expect(sentPackets()).toEqual([]);
	});
});

describe("guild join answer", () => {
	it("welcomes the player in the guild without replacing the list", async () => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildJoinPacketRes, { guildName: "Les Braves" }));

		const message = singleMessage(interaction);
		expect(message.method).toBe("followUp");
		expect(embedsOf(message)[0].description).toContain("**Les Braves**");
	});

	it("displays nothing once the interaction is forgotten", async () => {
		const { interaction } = await dispatchAfterExpiry(makePacket(CommandGuildJoinPacketRes, { guildName: "Les Braves" }));

		expect(interaction.messages).toEqual([]);
	});

	it.each([
		[GUILD_JOIN_ERRORS.FULL, /complète/u],
		[GUILD_JOIN_ERRORS.MIN_SCORE, /au moins 5\s000 points/u],
		[GUILD_JOIN_ERRORS.CLOSED, /ne recrute plus/u],
		[GUILD_JOIN_ERRORS.NOT_FOUND, /n'existe plus/u],
		[GUILD_JOIN_ERRORS.ALREADY_IN_GUILD, /déjà partie d'une guilde/u],
		[GUILD_JOIN_ERRORS.ON_ISLAND, /île mystérieuse/u]
	])("explains the refusal %s", async (error, explanation) => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildJoinErrorPacket, {
			error, ...error === GUILD_JOIN_ERRORS.MIN_SCORE ? { minScore: 5_000 } : {}
		}));

		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.description).toMatch(explanation);
	});
});

describe("/guildrecruitment request", () => {
	const [status, minimum] = optionsOf(guildRecruitmentCommand);

	it("only reads the settings when no option is filled", () => {
		const packet = packetOf(guildRecruitmentCommand);

		expect(packet).toBeInstanceOf(CommandGuildRecruitmentPacketReq);
		expect(packet).toEqual({});
	});

	it.each([
		["Open", "Ouvert", true],
		["Closed", "Fermé", false]
	])("turns the choice %s into the state of the recruitment, leaving the minimum score as it is", (name, frenchName, open) => {
		const choice = status.choices!.find(candidate => candidate.name === name)!;

		expect(choice.name_localizations?.fr).toBe(frenchName);
		expect(packetOf(guildRecruitmentCommand, { [status.name]: choice.value })).toEqual({ open });
	});

	it("can lower the minimum score to zero without touching the state", () => {
		expect(packetOf(guildRecruitmentCommand, { [minimum.name]: 0 })).toEqual({ minScore: 0 });
	});

	it("proposes only minimum scores Core accepts, written in the language of the player", () => {
		const choices = minimum.choices!;
		const highest = choices.at(-1)!;

		expect(choices.every(choice => GuildRecruitmentConstants.isMinScoreStep(Number(choice.value)))).toBe(true);
		expect(highest.name).toBe("1,000,000 points");
		expect(highest.name_localizations?.fr).toMatch(/^1\s000\s000 points$/u);
	});
});

describe("guild recruitment settings", () => {
	it("shows the current settings and how to change them", async () => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentPacketRes, {
			settings: {
				open: true, minScore: 10_000
			},
			changed: false
		}));

		const message = singleMessage(interaction);
		const { description } = embedsOf(message)[0];
		expect(message.method).toBe("editReply");
		expect(description).toMatch(/\*\*ouvert\*\*.*\*\*10\s000\*\*/u);
		expect(description).toContain("pour modifier le recrutement");
	});

	it("confirms the change in a direct reply when the command was not deferred", async () => {
		const {
			interaction, context
		} = fakeCommand();
		interaction.deferred = false;
		await dispatch(context, makePacket(CommandGuildRecruitmentPacketRes, {
			settings: {
				open: false, minScore: 0
			},
			changed: true
		}));

		const message = singleMessage(interaction);
		const { description } = embedsOf(message)[0];
		expect(message.method).toBe("reply");
		expect(description).toContain("nouvelles consignes");
		expect(description).toContain("**fermé**");
		expect(description).not.toContain("pour modifier le recrutement");
	});

	it("displays nothing once the interaction is forgotten", async () => {
		const { interaction } = await dispatchAfterExpiry(makePacket(CommandGuildRecruitmentPacketRes, {
			settings: {
				open: true, minScore: 0
			},
			changed: true
		}));

		expect(interaction.messages).toEqual([]);
	});

	it.each([
		[GUILD_RECRUITMENT_ERRORS.NO_OFFICE, "construire un bureau de recrutement"],
		[GUILD_RECRUITMENT_ERRORS.INVALID_MIN_SCORE, "ne fait pas partie des choix"]
	])("explains the refusal %s", async (error, explanation) => {
		const {
			interaction, context
		} = fakeCommand();
		await dispatch(context, makePacket(CommandGuildRecruitmentErrorPacket, { error }));

		const [embed] = embedsOf(singleMessage(interaction));
		expect(embed.color).toBe(ERROR_COLOR);
		expect(embed.description).toContain(explanation);
	});
});
