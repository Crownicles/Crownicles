import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));

import GuildCommand from "../../../../src/commands/guild/GuildCommand";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import {
	Guild, Guilds
} from "../../../../src/core/database/game/models/Guild";
import { Maps } from "../../../../src/core/maps/Maps";
import { CityDataController } from "../../../../src/data/City";
import { MapCache } from "../../../../src/core/maps/MapCache";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandGuildPacketReq, CommandGuildPacketRes
} from "../../../../../Lib/src/packets/commands/CommandGuildPacket";
import { GUILD_JOIN_ERRORS } from "../../../../../Lib/src/types/GuildRecruitment";
import { GuildConstants } from "../../../../../Lib/src/constants/GuildConstants";
import { GuildDailyConstants } from "../../../../../Lib/src/constants/GuildDailyConstants";
import { TopConstants } from "../../../../../Lib/src/constants/TopConstants";
import { hoursToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";
import {
	buildPlayer, PlayerValues, setupPlayerRowHarness
} from "../../database/models/PlayerRowFixture";
import {
	CHIEF_ID, CITY_ID, CITY_MAP_ID, ELDER_ID, GUILD_ID, GUILD_NAME, linkTo, loadMapCache, makeGuild
} from "./GuildFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const MEMBER_ID = 102;
const OTHER_CITY_MAP_ID = CityDataController.instance.getById("royal_castle")!.maps[0];

type GuildData = NonNullable<CommandGuildPacketRes["data"]>;

setupPlayerRowHarness();

let guild: Guild;
let continentLink: number;
let members: Player[];

function makeMember(values: PlayerValues = {}): Player {
	return buildPlayer({
		id: MEMBER_ID,
		keycloakId: `member-${values.id ?? MEMBER_ID}`,
		guildId: GUILD_ID,
		mapLinkId: continentLink,
		startTravelDate: new Date(NOW),
		insideCity: false,
		...values
	});
}

async function look(player: Player, request: Partial<CommandGuildPacketReq> = {}): Promise<CommandGuildPacketRes> {
	const response: CrowniclesPacket[] = [];
	await new GuildCommand().execute(response, player, makePacket(CommandGuildPacketReq, {
		askedPlayer: {}, ...request
	}));
	expect(response).toHaveLength(1);
	return response[0] as CommandGuildPacketRes;
}

async function lookAtGuild(player: Player): Promise<GuildData> {
	const { data } = await look(player, { askedGuildName: GUILD_NAME });
	if (!data) {
		throw new Error("The guild was not found");
	}
	return data;
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	await loadMapCache();
	continentLink = MapCache.continentMapLinks[0];
	guild = makeGuild();
	members = [makeMember({ id: CHIEF_ID }), makeMember()];

	vi.spyOn(Players, "getByKeycloakId").mockImplementation(keycloakId =>
		Promise.resolve(members.find(member => member.keycloakId === keycloakId) ?? null));
	vi.spyOn(Players, "getByGuild").mockImplementation(() => Promise.resolve(members));
	vi.spyOn(Players, "getRankById").mockResolvedValue(1);
	vi.spyOn(Maps, "getGuildMembersOnPveIsland").mockResolvedValue([]);
	vi.spyOn(Guilds, "getByName").mockImplementation(name => Promise.resolve(name === GUILD_NAME ? guild : null));
	vi.spyOn(Guilds, "getById").mockImplementation(id => Promise.resolve(id === GUILD_ID ? guild : null));
	vi.spyOn(Guilds, "getTotalRanked").mockResolvedValue(12);
	vi.spyOn(Guild.prototype, "getRanking").mockResolvedValue(4);
});

describe("finding the guild to show", () => {
	it("shows the guild of the player by default", async () => {
		const packet = await look(members[1]);

		expect(packet).toMatchObject({
			foundGuild: true,
			askedPlayerKeycloakId: members[1].keycloakId,
			data: {
				name: GUILD_NAME, chiefId: CHIEF_ID, elderId: ELDER_ID, rank: {
					rank: 4, numberOfGuilds: 12
				}
			}
		});
	});

	it("shows the guild of the asked player", async () => {
		const packet = await look(buildPlayer(), { askedPlayer: { keycloakId: members[0].keycloakId } });

		expect(packet.askedPlayerKeycloakId).toBe(members[0].keycloakId);
		expect(packet.data?.name).toBe(GUILD_NAME);
	});

	it.each<[string, Partial<CommandGuildPacketReq>]>([
		["the player has no guild", {}],
		["the asked player does not exist", { askedPlayer: { keycloakId: "nobody" } }],
		["no guild has this name", { askedGuildName: "Nothing" }],
		[
			"a guild is named but the asked player does not exist", {
				askedPlayer: { keycloakId: "nobody" }, askedGuildName: GUILD_NAME
			}
		]
	])("finds nothing when %s", async (_reason, request) => {
		const packet = await look(buildPlayer(), request);

		expect(packet.foundGuild).toBe(false);
		expect(packet.data).toBeUndefined();
	});

	it("finds nothing when the name cannot be looked up", async () => {
		vi.mocked(Guilds.getByName).mockRejectedValue(new Error("Incorrect string value"));

		expect((await look(members[1], { askedGuildName: "\u{1F600}" })).foundGuild).toBe(false);
	});

	it("tells a guild without points is unranked, unlike the others", async () => {
		expect((await lookAtGuild(members[1])).rank.unranked).toBe(false);
		vi.mocked(Guild.prototype.getRanking).mockResolvedValue(TopConstants.TOP_GUILD_NOT_RANKED_REASON.ZERO_POINTS);
		expect((await lookAtGuild(members[1])).rank.unranked).toBe(true);
	});
});

describe("what a guild tells about its members", () => {
	it("tells until when a newcomer is on probation, but not the others", async () => {
		const justBeforeEnd = new Date(NOW - GuildConstants.PROBATION_DURATION_MS + 1);
		members = [
			makeMember({
				id: CHIEF_ID, guildJoinedAt: justBeforeEnd
			}),
			makeMember({
				id: ELDER_ID, guildJoinedAt: justBeforeEnd
			}),
			makeMember({
				id: 103, guildJoinedAt: justBeforeEnd
			}),
			makeMember({
				id: 104, guildJoinedAt: new Date(NOW - GuildConstants.PROBATION_DURATION_MS)
			}),
			makeMember({
				id: 105, guildJoinedAt: null
			})
		];

		const data = await lookAtGuild(members[0]);

		expect(data.members.map(member => [member.id, member.probationEndsAt])).toEqual([
			[CHIEF_ID, undefined],
			[ELDER_ID, undefined],
			[103, NOW + 1],
			[104, undefined],
			[105, undefined]
		]);
	});

	it("tells who is on the boat, on the island, or an ally there", async () => {
		const longAgo = new Date(0);
		members = [
			makeMember({
				id: 103, mapLinkId: MapCache.boatEntryMapLinks[0]
			}),
			makeMember({
				id: 104, mapLinkId: MapCache.boatEntryMapLinks[0], startTravelDate: longAgo
			}),
			makeMember({
				id: 105, mapLinkId: MapCache.pveIslandMapLinks[0]
			}),
			makeMember({ id: 106 })
		];
		vi.mocked(Maps.getGuildMembersOnPveIsland).mockResolvedValue([members[2]]);

		const data = await lookAtGuild(members[3]);

		expect(data.members.map(member => member.islandStatus)).toEqual([
			{
				isOnPveIsland: false, isOnBoat: true, isPveIslandAlly: false, cannotBeJoinedOnBoat: false
			},
			{
				isOnPveIsland: false, isOnBoat: true, isPveIslandAlly: false, cannotBeJoinedOnBoat: true
			},
			{
				isOnPveIsland: true, isOnBoat: false, isPveIslandAlly: true, cannotBeJoinedOnBoat: false
			},
			{
				isOnPveIsland: false, isOnBoat: false, isPveIslandAlly: false, cannotBeJoinedOnBoat: false
			}
		]);
	});
});

describe("what a guild only tells its members", () => {
	it("tells its treasury and when its next daily reward is ready", async () => {
		guild = makeGuild({
			treasury: 1_234, lastDailyAt: new Date(NOW)
		});

		const data = await lookAtGuild(members[1]);

		expect(data.membership).toEqual({
			treasury: 1_234,
			daily: {
				availableAt: NOW + hoursToMilliseconds(GuildDailyConstants.TIME_BETWEEN_DAILIES),
				blockedByIsland: false
			},
			domain: {
				established: false, isInCity: false
			}
		});
		expect(data.recruitment).toBeUndefined();
	});

	it("tells the daily reward is frozen while a member explores the island", async () => {
		members.push(makeMember({
			id: 103, mapLinkId: MapCache.pveIslandMapLinks[0]
		}));

		expect((await lookAtGuild(members[1])).membership?.daily.blockedByIsland).toBe(true);
	});

	it.each([
		{
			where: "inside the city of the domain", insideCity: true, mapId: CITY_MAP_ID, isInCity: true
		},
		{
			where: "at the gates of the city", insideCity: false, mapId: CITY_MAP_ID, isInCity: false
		},
		{
			where: "inside another city", insideCity: true, mapId: OTHER_CITY_MAP_ID, isInCity: false
		}
	])("tells whether the domain can be entered from $where", async ({
		insideCity, mapId, isInCity
	}) => {
		guild = makeGuild({ domainCityId: CITY_ID });
		members = [
			makeMember({
				insideCity, mapLinkId: linkTo(mapId)
			})
		];

		expect((await lookAtGuild(members[0])).membership?.domain).toEqual({
			established: true, isInCity, mapLocationId: CITY_MAP_ID
		});
	});
});

describe("what a guild tells an outsider", () => {
	it("tells a player without a guild how to join a recruiting one", async () => {
		guild = makeGuild({
			recruitmentMinScore: 500, treasury: 1_234
		});

		const data = await lookAtGuild(buildPlayer({ score: 500 }));

		expect(data.recruitment).toEqual({
			id: GUILD_ID, name: GUILD_NAME, level: guild.level, memberCount: members.length, minScore: 500
		});
		expect(data.membership).toBeUndefined();
	});

	it("tells what stops them, a full guild coming before a score too low", async () => {
		guild = makeGuild({ recruitmentMinScore: 500 });
		const outsider = buildPlayer({ score: 499 });
		expect((await lookAtGuild(outsider)).recruitment?.blocker).toBe(GUILD_JOIN_ERRORS.MIN_SCORE);

		members = Array.from({ length: GuildConstants.MAX_GUILD_MEMBERS }, (_, index) => makeMember({ id: CHIEF_ID + index }));
		expect((await lookAtGuild(outsider)).recruitment?.blocker).toBe(GUILD_JOIN_ERRORS.FULL);
	});

	it("does not offer to join a closed guild", async () => {
		guild = makeGuild({ recruitmentOpen: false });

		expect((await lookAtGuild(buildPlayer())).recruitment).toBeUndefined();
	});

	it("neither offers to join nor tells the treasury to the member of another guild", async () => {
		const data = await lookAtGuild(buildPlayer({ guildId: GUILD_ID + 1 }));

		expect(data.recruitment).toBeUndefined();
		expect(data.membership).toBeUndefined();
	});
});
