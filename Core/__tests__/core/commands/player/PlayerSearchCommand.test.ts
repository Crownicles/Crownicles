import {
	beforeEach, describe, expect, it, vi
} from "vitest";

const commandRequires = vi.hoisted(() => vi.fn(() => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor));

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires,
	CommandUtils: {
		DISALLOWED_EFFECTS: {
			NOT_STARTED: ["notStarted"], NOT_STARTED_OR_DEAD: ["notStarted", "dead"]
		},
		WHERE: { EVERYWHERE: [] }
	}
}));

import PlayerSearchCommand from "../../../../src/commands/player/PlayerSearchCommand";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import { MapCache } from "../../../../src/core/maps/MapCache";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandPlayerSearchPacketReq, CommandPlayerSearchPacketRes
} from "../../../../../Lib/src/packets/commands/CommandPlayerSearchPacket";
import {
	PLAYER_SEARCH_OBSTACLES, PLAYER_SEARCH_PURPOSES, PlayerSearchConstants, PlayerSearchPurpose
} from "../../../../../Lib/src/constants/PlayerSearchConstants";
import { GuildConstants } from "../../../../../Lib/src/constants/GuildConstants";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { FoundPlayer } from "../../../../../Lib/src/types/FoundPlayer";
import {
	buildPlayer, PlayerValues
} from "../../database/models/PlayerRowFixture";
import {
	GUILD_ID, loadMapCache
} from "../guild/GuildFixture";

const SEEKER_ID = 1;
let playing: Player[];

function someone(id: number, values: PlayerValues = {}): Player {
	return buildPlayer({
		id,
		keycloakId: `account-${id}`,
		level: GuildConstants.REQUIRED_LEVEL,
		class: 4,
		guildId: null,
		petId: null,
		effectId: Effect.NO_EFFECT.id,
		mapLinkId: MapCache.continentMapLinks[0],
		...values
	});
}

async function search(purpose: PlayerSearchPurpose, ids: number[], seeker: PlayerValues = {}): Promise<FoundPlayer[]> {
	const response: CrowniclesPacket[] = [];
	await new PlayerSearchCommand().execute(response, someone(SEEKER_ID, {
		guildId: GUILD_ID, ...seeker
	}), makePacket(CommandPlayerSearchPacketReq, {
		purpose, keycloakIds: ids.map(id => `account-${id}`)
	}));
	expect(response).toEqual([expect.any(CommandPlayerSearchPacketRes)]);
	return (response[0] as CommandPlayerSearchPacketRes).players;
}

async function obstacleOf(purpose: PlayerSearchPurpose, values: PlayerValues, seeker: PlayerValues = {}): Promise<string | undefined> {
	playing = [someone(2, values)];
	return (await search(purpose, [2], seeker))[0].obstacle;
}

beforeEach(async () => {
	await loadMapCache();
	playing = [];
	vi.spyOn(Players, "getStartedByKeycloakIds").mockImplementation(ids => Promise.resolve(playing.filter(player => ids.includes(player.keycloakId))));
});

describe("players found by their name", () => {
	it("answers a knocked out player, who may read any profile", () => {
		expect(commandRequires).toHaveBeenCalledWith(CommandPlayerSearchPacketReq, expect.objectContaining({ disallowedEffects: ["notStarted"] }));
	});

	it("keep the order of the names, without those who never played nor the seeker", async () => {
		playing = [someone(SEEKER_ID), someone(3), someone(2)];
		expect(await search(PLAYER_SEARCH_PURPOSES.GUILD_INVITE, [2, 9, SEEKER_ID, 3])).toEqual([
			{
				keycloakId: "account-2", level: GuildConstants.REQUIRED_LEVEL, classId: 4
			},
			{
				keycloakId: "account-3", level: GuildConstants.REQUIRED_LEVEL, classId: 4
			}
		]);
	});

	it("can be anyone, the seeker included, when only their profile is looked for", async () => {
		playing = [someone(SEEKER_ID), someone(2, { effectId: Effect.DEAD.id }), someone(3, { guildId: GUILD_ID })];
		const found = await search(PLAYER_SEARCH_PURPOSES.PROFILE, [2, SEEKER_ID, 3]);
		expect(found.map(player => player.keycloakId)).toEqual(["account-2", `account-${SEEKER_ID}`, "account-3"]);
		expect(found.map(player => player.self)).toEqual([undefined, true, undefined]);
		expect(found.every(player => player.obstacle === undefined)).toBe(true);
	});

	it("are only a few", async () => {
		const ids = Array.from({ length: PlayerSearchConstants.MAX_RESULTS + 3 }, (_, index) => index + 2);
		playing = ids.map(id => someone(id));
		expect(await search(PLAYER_SEARCH_PURPOSES.GUILD_INVITE, ids)).toHaveLength(PlayerSearchConstants.MAX_RESULTS);
	});
});

describe("why a player found can't be chosen", () => {
	const {
		GUILD_INVITE, UNLOCK, PET_SALE
	} = PLAYER_SEARCH_PURPOSES;

	it("tells who can't join a guild", async () => {
		expect(await obstacleOf(GUILD_INVITE, {})).toBeUndefined();
		expect(await obstacleOf(GUILD_INVITE, { level: GuildConstants.REQUIRED_LEVEL - 1 })).toBe(PLAYER_SEARCH_OBSTACLES.LEVEL_TOO_LOW);
		expect(await obstacleOf(GUILD_INVITE, { guildId: 8 })).toBe(PLAYER_SEARCH_OBSTACLES.ALREADY_IN_GUILD);
		expect(await obstacleOf(GUILD_INVITE, { effectId: Effect.DEAD.id })).toBe(PLAYER_SEARCH_OBSTACLES.DEAD);
		expect(await obstacleOf(GUILD_INVITE, { mapLinkId: MapCache.pveIslandMapLinks[0] })).toBe(PLAYER_SEARCH_OBSTACLES.ON_ISLAND);
	});

	it("tells who is not in prison", async () => {
		expect(await obstacleOf(UNLOCK, { effectId: Effect.JAILED.id })).toBeUndefined();
		expect(await obstacleOf(UNLOCK, {})).toBe(PLAYER_SEARCH_OBSTACLES.NOT_JAILED);
	});

	it("tells who can't take a pet, but never that they lack money", async () => {
		expect(await obstacleOf(PET_SALE, { money: 0 })).toBeUndefined();
		expect(await obstacleOf(PET_SALE, { guildId: GUILD_ID })).toBe(PLAYER_SEARCH_OBSTACLES.SAME_GUILD);
		expect(await obstacleOf(PET_SALE, { petId: 5 })).toBe(PLAYER_SEARCH_OBSTACLES.HAS_PET);
		expect(await obstacleOf(PET_SALE, { effectId: Effect.DEAD.id })).toBe(PLAYER_SEARCH_OBSTACLES.DEAD);
		expect(await obstacleOf(PET_SALE, {}, { guildId: null })).toBeUndefined();
	});
});
