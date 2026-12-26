import { vi } from "vitest";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import { Guild } from "../../../../src/core/database/game/models/Guild";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../../../../src/core/database/game/models/PlayerMissionsInfo";
import { LogsDatabase } from "../../../../src/core/database/logs/LogsDatabase";
import { LogsQuestRequests } from "../../../../src/core/database/logs/requests/LogsQuestRequests";
import { LogsMapLinks } from "../../../../src/core/database/logs/models/LogsMapLinks";
import { MapCache } from "../../../../src/core/maps/MapCache";
import { MapLinkDataController } from "../../../../src/data/MapLink";
import {
	LockedRowNotFoundError, LockKey, withLockedEntities
} from "../../../../../Lib/src/locks/withLockedEntities";
import { runInFakeTransaction } from "../../FakeTransaction";
import {
	buildPlayer, PlayerRowHarness, PlayerValues
} from "../../database/models/PlayerRowFixture";

export const GUILD_ID = 3;

export const GUILD_NAME = "Aurore";

export const CHIEF_ID = 100;

export const ELDER_ID = 101;

/** A continent map holding a city, and that city */
export const CITY_MAP_ID = 6;

export const CITY_ID = "boug_coton";

type GuildColumns = Pick<Guild,
	"id" | "name" | "guildDescription" | "score" | "level" | "experience" | "chiefId" | "elderId" | "treasury" | "domainCityId" | "lastDailyAt"
	| "commonFood" | "carnivorousFood" | "herbivorousFood" | "ultimateFood"
	| "shopLevel" | "shelterLevel" | "pantryLevel" | "trainingGroundLevel" | "recruitmentOfficeLevel" | "recruitmentOpen" | "recruitmentMinScore">;

/**
 * Guild with the Guild prototype, so that its methods work, and a recruitment office open to everyone by default
 */
export function makeGuild(overrides: Partial<GuildColumns> = {}): Guild & { save: ReturnType<typeof vi.fn> } {
	return Object.assign(Object.create(Guild.prototype) as Guild, {
		id: GUILD_ID,
		name: GUILD_NAME,
		guildDescription: "A guild",
		score: 0,
		level: 20,
		experience: 0,
		chiefId: CHIEF_ID,
		elderId: ELDER_ID,
		treasury: 0,
		domainCityId: null,
		lastDailyAt: new Date(0),
		commonFood: 0,
		carnivorousFood: 0,
		herbivorousFood: 0,
		ultimateFood: 0,
		shopLevel: 0,
		shelterLevel: 0,
		pantryLevel: 0,
		trainingGroundLevel: 0,
		recruitmentOfficeLevel: 1,
		recruitmentOpen: true,
		recruitmentMinScore: 0,
		...overrides,
		save: vi.fn().mockResolvedValue(undefined)
	});
}

export function makeMembers(count: number, values: PlayerValues = {}): Player[] {
	return Array.from({ length: count }, (_, index) => buildPlayer({
		id: CHIEF_ID + index,
		keycloakId: `member-${index}`,
		guildId: GUILD_ID,
		...values
	}));
}

/**
 * Fill the map cache from the real map data, only leaving out the ids the logs database gives them
 */
export async function loadMapCache(): Promise<void> {
	vi.spyOn(LogsMapLinks, "findAll").mockResolvedValue([]);
	await MapCache.init();
}

export function linkTo(mapId: number): number {
	const link = MapLinkDataController.instance.getAll()
		.find(candidate => candidate.endMap === mapId);
	if (!link) {
		throw new Error(`No link leads to the map ${mapId}`);
	}
	return link.id;
}

/** What the database holds besides the player row of the harness */
export type GuildWorld = {
	guild: Guild | null;
	members: Player[];
	hasEverBeenInAGuild: boolean;
};

function lockedGuild(key: LockKey, { guild }: GuildWorld): Guild {
	if (key.model !== Guild || guild?.id !== key.id) {
		throw new LockedRowNotFoundError(key.model.name, key.id);
	}
	return guild;
}

function lockedRow(key: LockKey, harness: PlayerRowHarness, world: GuildWorld): unknown {
	if (key.model === Player) {
		return harness.caller();
	}
	return key.model === PlayerMissionsInfo ? {} : lockedGuild(key, world);
}

/** A save persists the row the next lock reads */
function persistPlayerSaves(harness: PlayerRowHarness): void {
	vi.spyOn(Player.prototype, "save").mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		for (const field of this.changed() || []) {
			this.changed(field as keyof Player, false);
		}
		return Promise.resolve(this);
	});
}

/**
 * Lock the joining player (the row of the harness), the guild of the world and the missions info. The rows are read when
 * the lock is taken, so a test can change them between the request and the lock. `withLockedEntities` has to be mocked by
 * the test file.
 */
export function useGuildWorld(harness: PlayerRowHarness, world: GuildWorld): void {
	vi.mocked(withLockedEntities).mockImplementation((keys, body) =>
		runInFakeTransaction(async () => await body(keys.map(key => lockedRow(key, harness, world)) as never)));
	persistPlayerSaves(harness);
	vi.spyOn(Players, "getByGuild").mockImplementation(guildId =>
		Promise.resolve(world.members.filter(member => member.guildId === guildId)));
	vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({} as PlayerMissionsInfo);
	vi.spyOn(LogsQuestRequests, "hasEverBeenInAGuild").mockImplementation(() => Promise.resolve(world.hasEverBeenInAGuild));

	// Once the join is logged, the player has been in a guild
	vi.spyOn(LogsDatabase, "logGuildJoin").mockImplementation(() => {
		world.hasEverBeenInAGuild = true;
		return Promise.resolve();
	});
}
