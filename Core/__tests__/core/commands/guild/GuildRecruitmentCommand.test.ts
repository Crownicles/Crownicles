import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	FindOptions, Op, OrderItem
} from "sequelize";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));
vi.mock("../../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: vi.fn()
}));
vi.mock("../../../../src/core/quests/Quests", async importOriginal => ({
	...await importOriginal<typeof import("../../../../src/core/quests/Quests")>(),
	notifyQuestStepCompleted: vi.fn()
}));

import GuildRecruitmentCommand from "../../../../src/commands/guild/GuildRecruitmentCommand";
import { Player } from "../../../../src/core/database/game/models/Player";
import { Guild } from "../../../../src/core/database/game/models/Guild";
import { LogsDatabase } from "../../../../src/core/database/logs/LogsDatabase";
import { notifyQuestStepCompleted } from "../../../../src/core/quests/Quests";
import { MapCache } from "../../../../src/core/maps/MapCache";
import { withLockedEntities } from "../../../../../Lib/src/locks/withLockedEntities";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandGuildJoinPacketReq, CommandGuildRecruitmentListPacketReq, CommandGuildRecruitmentListPacketRes, CommandGuildRecruitmentPacketReq
} from "../../../../../Lib/src/packets/commands/CommandGuildRecruitmentPacket";
import {
	GUILD_JOIN_ERRORS, GUILD_RECRUITMENT_ERRORS
} from "../../../../../Lib/src/types/GuildRecruitment";
import { GuildRecruitmentConstants } from "../../../../../Lib/src/constants/GuildRecruitmentConstants";
import { GuildConstants } from "../../../../../Lib/src/constants/GuildConstants";
import { QUEST_IDS } from "../../../../../Lib/src/constants/QuestConstants";
import {
	KEYCLOAK_ID, PLAYER_ID, PlayerValues, setupPlayerRowHarness
} from "../../database/models/PlayerRowFixture";
import { describePackets } from "../../report/CityHandlerFixture";
import {
	GUILD_ID, GUILD_NAME, GuildWorld, loadMapCache, makeGuild, makeMembers, useGuildWorld
} from "./GuildFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const MIN_SCORE = GuildRecruitmentConstants.MIN_SCORE_STEPS[2];

const harness = setupPlayerRowHarness();
let world: GuildWorld;

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	vi.mocked(notifyQuestStepCompleted).mockClear();
	world = {
		guild: makeGuild(),
		members: makeMembers(1),
		hasEverBeenInAGuild: true
	};
	useGuildWorld(harness, world);
	await loadMapCache();
});

describe("recruitment settings", () => {
	async function changeSettings(settings: Partial<CommandGuildRecruitmentPacketReq>): Promise<CrowniclesPacket[]> {
		harness.row = {
			...harness.row,
			guildId: GUILD_ID
		};
		const response: CrowniclesPacket[] = [];
		await new GuildRecruitmentCommand().settings(response, harness.caller(), makePacket(CommandGuildRecruitmentPacketReq, settings));
		return response;
	}

	it("tells the settings without touching the guild when nothing is asked to change", async () => {
		const guild = makeGuild({ elderId: PLAYER_ID, recruitmentMinScore: MIN_SCORE });
		world.guild = guild;

		expect(describePackets(await changeSettings({}))).toEqual([
			[
				"CommandGuildRecruitmentPacketRes", {
					settings: {
						open: true, minScore: MIN_SCORE
					},
					changed: false
				}
			]
		]);
		expect(guild.save).not.toHaveBeenCalled();
	});

	it.each([
		{
			change: { open: false }, settings: {
				open: false, minScore: MIN_SCORE
			}
		},
		{
			change: { minScore: 0 }, settings: {
				open: true, minScore: 0
			}
		}
	])("only changes what is sent: $change", async ({
		change, settings
	}) => {
		const guild = makeGuild({ elderId: PLAYER_ID, recruitmentMinScore: MIN_SCORE });
		world.guild = guild;

		expect(describePackets(await changeSettings(change))).toEqual([
			[
				"CommandGuildRecruitmentPacketRes", {
					settings, changed: true
				}
			]
		]);
		expect(guild).toMatchObject({
			recruitmentOpen: settings.open, recruitmentMinScore: settings.minScore
		});
		expect(guild.save).toHaveBeenCalledOnce();
	});

	it.each([MIN_SCORE + 1, -1])("refuses a minimum score that is not a step (%i)", async minScore => {
		const guild = makeGuild({ elderId: PLAYER_ID });
		world.guild = guild;

		expect(describePackets(await changeSettings({
			open: false, minScore
		}))).toEqual([["CommandGuildRecruitmentErrorPacket", { error: GUILD_RECRUITMENT_ERRORS.INVALID_MIN_SCORE }]]);
		expect(guild).toMatchObject({
			recruitmentOpen: true, recruitmentMinScore: 0
		});
	});

	it.each([{}, { open: true }])("refuses a guild without a recruitment office, asked for %o", async change => {
		const guild = makeGuild({
			recruitmentOfficeLevel: 0, recruitmentOpen: false
		});
		world.guild = guild;

		expect(describePackets(await changeSettings(change))).toEqual([["CommandGuildRecruitmentErrorPacket", { error: GUILD_RECRUITMENT_ERRORS.NO_OFFICE }]]);
		expect(guild.recruitmentOpen).toBe(false);
		expect(guild.save).not.toHaveBeenCalled();
	});
});

describe("recruiting guilds list", () => {
	const PLAYER_SCORE = 3_000;

	let guilds: Guild[];
	let memberCounts: Map<number, number>;

	/** SQL `LIKE`, whose wildcards are escaped by a backslash */
	function matchesLike(text: string, pattern: string): boolean {
		const source = pattern.replace(/\\?[\s\S]/g, token => {
			if (token === "%") {
				return ".*";
			}
			return token === "_" ? "." : token.slice(-1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		});
		return new RegExp(`^${source}$`, "i").test(text);
	}

	function matchesCondition(value: unknown, condition: unknown): boolean {
		if (typeof condition !== "object" || condition === null) {
			return value === condition;
		}
		return Object.getOwnPropertySymbols(condition).every(operator => {
			const operand = (condition as Record<symbol, unknown>)[operator];
			switch (operator) {
				case Op.gt:
					return Number(value) > Number(operand);
				case Op.lte:
					return Number(value) <= Number(operand);
				case Op.like:
					return matchesLike(String(value), String(operand));
				default:
					throw new Error(`Unknown operator ${String(operator)}`);
			}
		});
	}

	/** The guilds table: runs the few operators the listings use on the guilds of the test */
	function queryGuilds(options: FindOptions = {}): Promise<Guild[]> {
		const order = (options.order ?? []) as OrderItem[] as [keyof Guild, "ASC" | "DESC"][];
		const found = guilds
			.filter(guild => Object.entries(options.where ?? {}).every(([column, condition]) => matchesCondition(guild[column as keyof Guild], condition)))
			.sort((left, right) => {
				for (const [column, direction] of order) {
					const difference = Number(left[column]) - Number(right[column]);
					if (difference !== 0) {
						return direction === "DESC" ? -difference : difference;
					}
				}
				return 0;
			});
		return Promise.resolve(found.slice(0, options.limit ?? undefined));
	}

	async function list(search?: string): Promise<CommandGuildRecruitmentListPacketRes> {
		harness.row = {
			...harness.row,
			score: PLAYER_SCORE
		};
		const response: CrowniclesPacket[] = [];
		await new GuildRecruitmentCommand().list(response, harness.caller(), makePacket(CommandGuildRecruitmentListPacketReq, search === undefined ? {} : { search }));
		expect(response).toHaveLength(1);
		return response[0] as CommandGuildRecruitmentListPacketRes;
	}

	function namesOf(packet: CommandGuildRecruitmentListPacketRes): string[] {
		return packet.guilds.map(guild => guild.name);
	}

	beforeEach(() => {
		memberCounts = new Map();
		guilds = [];
		vi.spyOn(Guild, "findAll").mockImplementation(queryGuilds as typeof Guild.findAll);
		vi.spyOn(Player, "count").mockImplementation(((options: { where: { guildId: number[] } }) => Promise.resolve(
			[...memberCounts]
				.filter(([guildId]) => options.where.guildId.includes(guildId))
				.map(([guildId, count]) => ({
					guildId, count
				}))
		)) as unknown as typeof Player.count);
	});

	it("suggests the guilds the player can join, the most demanding then the most advanced first", async () => {
		guilds = [
			makeGuild({
				id: 1, name: "Everyone", level: 10
			}),
			makeGuild({
				id: 2, name: "Advanced", level: 90
			}),
			makeGuild({
				id: 3, name: "Demanding", recruitmentMinScore: PLAYER_SCORE
			}),
			makeGuild({
				id: 4, name: "Too demanding", recruitmentMinScore: PLAYER_SCORE + 1
			}),
			makeGuild({
				id: 5, name: "Closed", recruitmentOpen: false
			}),
			makeGuild({
				id: 6, name: "Without office", recruitmentOfficeLevel: 0
			}),
			makeGuild({
				id: 7, name: "Full"
			})
		];
		memberCounts = new Map([[1, 2], [3, GuildConstants.MAX_GUILD_MEMBERS - 1], [7, GuildConstants.MAX_GUILD_MEMBERS]]);

		const packet = await list();

		expect(namesOf(packet)).toEqual(["Demanding", "Advanced", "Everyone"]);
		expect(packet.guilds[2]).toEqual({
			id: 1, name: "Everyone", level: 10, memberCount: 2, minScore: 0
		});
		expect(packet.playerScore).toBe(PLAYER_SCORE);
	});

	it("fills the suggestions with the next guilds when the first ones are full", async () => {
		const full = 5;
		guilds = Array.from({ length: GuildRecruitmentConstants.LIST_LIMIT + full + 1 }, (_, index) => makeGuild({
			id: index + 1, name: `Guild ${index + 1}`, level: 100 - index
		}));
		memberCounts = new Map(guilds.slice(0, full).map(guild => [guild.id, GuildConstants.MAX_GUILD_MEMBERS]));

		const names = namesOf(await list());

		expect(names).toHaveLength(GuildRecruitmentConstants.LIST_LIMIT);
		expect(names[0]).toBe(`Guild ${full + 1}`);
	});

	it("shows in a search the guilds that cannot be joined yet, and why, but not the closed ones", async () => {
		guilds = [
			makeGuild({
				id: 1, name: "Red wolves", recruitmentMinScore: PLAYER_SCORE + 1, level: 30
			}),
			makeGuild({
				id: 2, name: "The WOLF", level: 20
			}),
			makeGuild({
				id: 3, name: "Wolfpack", level: 10
			}),
			makeGuild({
				id: 4, name: "Closed wolves", recruitmentOpen: false
			}),
			makeGuild({
				id: 5, name: "Bears"
			})
		];
		memberCounts = new Map([[2, GuildConstants.MAX_GUILD_MEMBERS]]);

		const packet = await list("  wol ");

		expect(packet.search).toBe("wol");
		expect(packet.guilds.map(({
			name, blocker
		}) => [name, blocker])).toEqual([["Red wolves", GUILD_JOIN_ERRORS.MIN_SCORE], ["The WOLF", GUILD_JOIN_ERRORS.FULL], ["Wolfpack", undefined]]);
	});

	it.each([["%", "100% loot"], ["_", "snake_case"], ["\\", "back\\slash"]])("searches the wildcard %s as an ordinary character", async (search, expected) => {
		guilds = ["100% loot", "snake_case", "back\\slash", "Plain"].map((name, index) => makeGuild({
			id: index + 1, name
		}));

		expect(namesOf(await list(search))).toEqual([expected]);
	});

	it("suggests guilds when the search is blank", async () => {
		guilds = [makeGuild({ recruitmentMinScore: PLAYER_SCORE + 1 })];

		const packet = await list("   ");

		expect(packet.guilds).toEqual([]);
		expect(packet.search).toBeUndefined();
	});

	it("only keeps the beginning of a search longer than a guild name", async () => {
		const longestName = "a".repeat(GuildConstants.GUILD_NAME_LENGTH_RANGE.MAX);
		guilds = [makeGuild({ name: longestName })];

		expect(namesOf(await list(`${longestName}bcd`))).toEqual([longestName]);
	});
});

describe("joining a recruiting guild", () => {
	async function join(values: PlayerValues = {}, guildId = GUILD_ID): Promise<CrowniclesPacket[]> {
		harness.row = {
			...harness.row,
			...values
		};
		const response: CrowniclesPacket[] = [];
		await new GuildRecruitmentCommand().join(response, harness.caller(), makePacket(CommandGuildJoinPacketReq, { guildId }));
		return response;
	}

	async function expectRefused(joining: Promise<CrowniclesPacket[]>, error: Record<string, unknown>): Promise<void> {
		const guildBefore = harness.row.guildId;
		expect(describePackets(await joining)).toEqual([["CommandGuildJoinErrorPacket", error]]);
		expect(harness.row.guildId).toBe(guildBefore);
		expect(harness.missionUpdates).toEqual([]);
		expect(LogsDatabase.logGuildJoin).not.toHaveBeenCalled();
	}

	it("makes the player a member on probation and moves the missions on", async () => {
		const guild = makeGuild({
			level: 42, recruitmentMinScore: MIN_SCORE
		});
		world.guild = guild;

		expect(describePackets(await join({ score: MIN_SCORE }))).toEqual([["CommandGuildJoinPacketRes", { guildName: GUILD_NAME }]]);

		expect(harness.row).toMatchObject({
			guildId: GUILD_ID, guildJoinedAt: new Date(NOW)
		});
		expect(harness.missionUpdates).toEqual([
			{
				missionId: "joinGuild", count: 1, set: false
			},
			{
				missionId: "guildLevel", count: 42, set: true
			}
		]);
		expect(LogsDatabase.logGuildJoin).toHaveBeenCalledWith(guild, KEYCLOAK_ID, KEYCLOAK_ID);
	});

	it("makes the guild wait again for its daily reward", async () => {
		const guild = makeGuild();
		world.guild = guild;

		await join();

		expect(guild.lastDailyAt).toEqual(new Date(NOW));
		expect(guild.save).toHaveBeenCalledOnce();
	});

	it("completes the quest step on the first guild of the player only", async () => {
		world.hasEverBeenInAGuild = false;
		await join();
		expect(notifyQuestStepCompleted).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ keycloakId: KEYCLOAK_ID }), {
			questId: QUEST_IDS.SEALED_LETTER, stepId: "joinGuild"
		});

		await join({ guildId: null });
		expect(harness.row.guildId).toBe(GUILD_ID);
		expect(notifyQuestStepCompleted).toHaveBeenCalledOnce();
	});

	it("refuses a player who is already in a guild", async () => {
		await expectRefused(join({ guildId: 99 }), { error: GUILD_JOIN_ERRORS.ALREADY_IN_GUILD });
	});

	it("refuses a player who entered another guild while they were joining", async () => {
		const player = harness.caller();
		harness.row = {
			...harness.row,
			guildId: 99
		};
		const response: CrowniclesPacket[] = [];

		await expectRefused(
			new GuildRecruitmentCommand().join(response, player, makePacket(CommandGuildJoinPacketReq, { guildId: GUILD_ID })).then(() => response),
			{ error: GUILD_JOIN_ERRORS.ALREADY_IN_GUILD }
		);
	});

	it.each([
		["the mysterious island", (): number => MapCache.pveIslandMapLinks[0]],
		["the boat", (): number => MapCache.boatEntryMapLinks[0]]
	])("refuses a player on %s", async (_place, mapLinkId) => {
		await expectRefused(join({ mapLinkId: mapLinkId() }), { error: GUILD_JOIN_ERRORS.ON_ISLAND });
	});

	it.each([{ recruitmentOpen: false }, { recruitmentOfficeLevel: 0 }])("refuses a guild that does not recruit (%o)", async columns => {
		world.guild = makeGuild(columns);
		await expectRefused(join(), { error: GUILD_JOIN_ERRORS.CLOSED });
	});

	it("tells the missing score", async () => {
		world.guild = makeGuild({ recruitmentMinScore: MIN_SCORE });
		await expectRefused(join({ score: MIN_SCORE - 1 }), {
			error: GUILD_JOIN_ERRORS.MIN_SCORE, minScore: MIN_SCORE
		});
	});

	it("refuses a full guild", async () => {
		world.members = makeMembers(GuildConstants.MAX_GUILD_MEMBERS);
		await expectRefused(join(), { error: GUILD_JOIN_ERRORS.FULL });
	});

	it("tells when the guild does not exist anymore", async () => {
		world.guild = null;
		await expectRefused(join(), { error: GUILD_JOIN_ERRORS.NOT_FOUND });
	});

	it("does not disguise an unexpected failure as a missing guild", async () => {
		vi.mocked(withLockedEntities).mockRejectedValue(new Error("Lock wait timeout"));
		await expect(join()).rejects.toThrow("Lock wait timeout");
	});
});
