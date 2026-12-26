import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: { DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] } }
}));
vi.mock("../../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: vi.fn()
}));

import GuildInviteCommand from "../../../../src/commands/guild/GuildInviteCommand";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import { Guilds } from "../../../../src/core/database/game/models/Guild";
import { LogsDatabase } from "../../../../src/core/database/logs/LogsDatabase";
import { MapCache } from "../../../../src/core/maps/MapCache";
import { BlockingUtils } from "../../../../src/core/utils/BlockingUtils";
import { PacketUtils } from "../../../../src/core/utils/PacketUtils";
import { ReactionCollectorController } from "../../../../src/core/utils/ReactionsCollector";
import { withLockedEntities } from "../../../../../Lib/src/locks/withLockedEntities";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandGuildInvitePacketReq } from "../../../../../Lib/src/packets/commands/CommandGuildInvitePacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorCreationPacket, ReactionCollectorReactPacket, ReactionCollectorRefuseReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { GuildConstants } from "../../../../../Lib/src/constants/GuildConstants";
import { Effect } from "../../../../../Lib/src/types/Effect";
import {
	buildPlayer, KEYCLOAK_ID, PlayerValues, setupPlayerRowHarness
} from "../../database/models/PlayerRowFixture";
import { describePackets } from "../../report/CityHandlerFixture";
import {
	GUILD_ID, GUILD_NAME, GuildWorld, loadMapCache, makeGuild, makeMembers, useGuildWorld
} from "./GuildFixture";

const AUTHOR = "author";
const INVITED_RANK = 12;
const INVITATION = {
	invitedPlayerKeycloakId: KEYCLOAK_ID, guildName: GUILD_NAME
};
const DISCORD_CONTEXT = {
	keycloakId: AUTHOR, frontEndOrigin: "discord", frontEndSubOrigin: "", discord: {}
} as PacketContext;
const APP_CONTEXT: PacketContext = {
	keycloakId: AUTHOR, frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}
};

type Reaction = typeof ReactionCollectorAcceptReaction | typeof ReactionCollectorRefuseReaction;

// The row of the harness is the invited player
const harness = setupPlayerRowHarness();
let world: GuildWorld;
let sent: {
	keycloakId?: string; packets: CrowniclesPacket[];
}[];

function makeAuthor(values: PlayerValues = {}): Player {
	return buildPlayer({
		id: 100, keycloakId: AUTHOR, guildId: GUILD_ID, ...values
	});
}

async function invite(context: PacketContext, request: Partial<CommandGuildInvitePacketReq> = {}, author = makeAuthor()): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await new GuildInviteCommand().execute(response, author, makePacket(CommandGuildInvitePacketReq, {
		invitedPlayerKeycloakId: KEYCLOAK_ID, ...request
	}), context);
	return response;
}

async function answer(collector: CrowniclesPacket, reaction: Reaction): Promise<CrowniclesPacket[]> {
	if (!(collector instanceof ReactionCollectorCreationPacket)) {
		throw new Error("The invitation was not sent");
	}
	const response: CrowniclesPacket[] = [];
	await ReactionCollectorController.reactPacket(response, makePacket(ReactionCollectorReactPacket, {
		id: collector.id,
		keycloakId: KEYCLOAK_ID,
		reactionIndex: collector.reactions.findIndex(({ type }) => type === reaction.name)
	}));
	return response;
}

/** The outcome of an invitation answered on Discord, without the packet closing the collector */
async function inviteThenAnswer(reaction: Reaction, beforeAnswer: () => void = (): void => {}): Promise<ReturnType<typeof describePackets>> {
	const [collector] = await invite(DISCORD_CONTEXT);
	beforeAnswer();
	return describePackets(await answer(collector, reaction)).filter(([name]) => name !== "ReactionCollectorStopPacket");
}

beforeEach(async () => {
	world = {
		guild: makeGuild(),
		members: makeMembers(1),
		hasEverBeenInAGuild: true
	};
	useGuildWorld(harness, world);
	await loadMapCache();
	harness.row = {
		...harness.row,
		level: GuildConstants.REQUIRED_LEVEL,
		mapLinkId: MapCache.continentMapLinks[0]
	};
	sent = [];
	vi.spyOn(Players, "getByKeycloakId").mockImplementation(keycloakId => Promise.resolve(keycloakId === KEYCLOAK_ID ? harness.caller() : null));
	vi.spyOn(Players, "getByRank").mockImplementation(rank => Promise.resolve(rank === INVITED_RANK ? harness.caller() : null));
	vi.spyOn(Guilds, "getById").mockImplementation(id => Promise.resolve(world.guild?.id === id ? world.guild : null));
	vi.spyOn(PacketUtils, "sendPackets").mockImplementation((context, packets) => {
		sent.push({
			keycloakId: context.keycloakId, packets
		});
	});
});

describe("sending a guild invitation", () => {
	it.each<[string, Partial<CommandGuildInvitePacketReq>]>([
		["account", { invitedPlayerKeycloakId: "nobody" }],
		["rank", { invitedPlayerRank: INVITED_RANK + 1 }]
	])("tells when no player has this %s", async (_kind, request) => {
		expect(describePackets(await invite(DISCORD_CONTEXT, request))).toEqual([["CommandGuildInvitePlayerNotFound", {}]]);
	});

	it("finds the invited player by rank, whatever the account sent along", async () => {
		const [collector] = await invite(DISCORD_CONTEXT, {
			invitedPlayerKeycloakId: "", invitedPlayerRank: INVITED_RANK
		});

		expect(collector).toBeInstanceOf(ReactionCollectorCreationPacket);
		await answer(collector, ReactionCollectorRefuseReaction);
	});

	it.each<[string, () => PlayerValues, string]>([
		["whose level is too low", (): PlayerValues => ({ level: GuildConstants.REQUIRED_LEVEL - 1 }), "CommandGuildInviteLevelTooLow"],
		["who already has a guild", (): PlayerValues => ({ guildId: 99 }), "CommandGuildInviteAlreadyInAGuild"],
		["who is dead", (): PlayerValues => ({ effectId: Effect.DEAD.id }), "CommandGuildInviteInvitedPlayerIsDead"],
		["who is on the island", (): PlayerValues => ({ mapLinkId: MapCache.pveIslandMapLinks[0] }), "CommandGuildInviteInvitedPlayerIsOnPveIsland"],
		["who is on the boat", (): PlayerValues => ({ mapLinkId: MapCache.boatEntryMapLinks[0] }), "CommandGuildInviteInvitedPlayerIsOnPveIsland"]
	])("does not invite a player %s", async (_reason, values, error) => {
		harness.row = {
			...harness.row,
			...values()
		};

		expect(describePackets(await invite(APP_CONTEXT))).toEqual([[error, INVITATION]]);
		expect(sent).toEqual([]);
		expect(BlockingUtils.isPlayerBlocked(KEYCLOAK_ID)).toBe(false);
	});

	it("does not invite into a full guild", async () => {
		world.members = makeMembers(GuildConstants.MAX_GUILD_MEMBERS);

		expect(describePackets(await invite(DISCORD_CONTEXT))).toEqual([["CommandGuildInviteGuildIsFull", INVITATION]]);
	});

	it("does not invite on behalf of a player without a guild", async () => {
		const response = await invite(DISCORD_CONTEXT, {}, makeAuthor({ guildId: null }));

		expect(describePackets(response)).toEqual([
			[
				"CommandGuildInviteInvitingPlayerNotInGuild", {
					invitedPlayerKeycloakId: KEYCLOAK_ID, guildName: undefined
				}
			]
		]);
	});

	it("blocks both players until the invitation is answered", async () => {
		const [collector] = await invite(DISCORD_CONTEXT);
		expect([KEYCLOAK_ID, AUTHOR].map(keycloakId => BlockingUtils.isPlayerBlocked(keycloakId))).toEqual([true, true]);

		await answer(collector, ReactionCollectorRefuseReaction);
		expect([KEYCLOAK_ID, AUTHOR].map(keycloakId => BlockingUtils.isPlayerBlocked(keycloakId))).toEqual([false, false]);
	});
});

describe("answering a guild invitation", () => {
	it("makes the player join on behalf of the author", async () => {
		const guild = makeGuild({ level: 42 });
		world.guild = guild;

		expect(await inviteThenAnswer(ReactionCollectorAcceptReaction)).toEqual([["CommandGuildInviteAcceptPacketRes", INVITATION]]);

		expect(harness.row.guildId).toBe(GUILD_ID);
		expect(harness.missionUpdates.map(({ missionId }) => missionId)).toEqual(["joinGuild", "guildLevel"]);
		expect(LogsDatabase.logGuildJoin).toHaveBeenCalledWith(guild, KEYCLOAK_ID, AUTHOR);
		expect(sent).toEqual([]);
	});

	it("leaves the player free when they refuse", async () => {
		expect(await inviteThenAnswer(ReactionCollectorRefuseReaction)).toEqual([["CommandGuildInviteRefusePacketRes", INVITATION]]);
		expect(harness.row.guildId).toBeNull();
	});

	it.each([
		[ReactionCollectorAcceptReaction, "CommandGuildInviteAcceptPacketRes"],
		[ReactionCollectorRefuseReaction, "CommandGuildInviteRefusePacketRes"]
	] as const)("asks the player in their own app, then only tells the author the outcome (%o)", async (reaction, outcome) => {
		expect(describePackets(await invite(APP_CONTEXT))).toEqual([["CommandGuildInvitePendingPacket", INVITATION]]);
		expect(sent).toHaveLength(1);
		expect(sent[0].keycloakId).toBe(KEYCLOAK_ID);

		await answer(sent[0].packets[0], reaction);

		expect(sent).toHaveLength(2);
		expect(sent[1].keycloakId).toBe(AUTHOR);
		expect(describePackets(sent[1].packets)).toEqual([[outcome, INVITATION]]);
	});

	it.each<[string, () => void, string]>([
		[
			"the guild filled up", (): void => {
				world.members = makeMembers(GuildConstants.MAX_GUILD_MEMBERS);
			}, "CommandGuildInviteGuildIsFull"
		],
		[
			"the player entered another guild", (): void => {
				harness.row = {
					...harness.row, guildId: 99
				};
			}, "CommandGuildInviteAlreadyInAGuild"
		],
		[
			"the guild was destroyed", (): void => {
				world.guild = null;
			}, "CommandGuildInviteInvitingPlayerNotInGuild"
		]
	])("does not make the player join when %s in the meantime", async (_reason, change, error) => {
		expect(await inviteThenAnswer(ReactionCollectorAcceptReaction, change)).toEqual([[error, INVITATION]]);

		expect(harness.row.guildId).not.toBe(GUILD_ID);
		expect(harness.missionUpdates).toEqual([]);
		expect(LogsDatabase.logGuildJoin).not.toHaveBeenCalled();
	});

	it("does not disguise an unexpected failure as a destroyed guild", async () => {
		vi.mocked(withLockedEntities).mockRejectedValue(new Error("Lock wait timeout"));

		await expect(inviteThenAnswer(ReactionCollectorAcceptReaction)).rejects.toThrow("Lock wait timeout");
	});
});
