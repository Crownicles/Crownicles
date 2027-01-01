import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { ITestCommand } from "../../../src/core/CommandsTest";
import { commandInfo as createHome } from "../../../src/commands/admin/testCommands/Home/CreateHomeTestCommand";
import { commandInfo as createGuild } from "../../../src/commands/admin/testCommands/Guild/CreateGuildTestCommand";
import { commandInfo as revive } from "../../../src/commands/admin/testCommands/Player/ReviveTestCommand";
import {
	Home, Homes
} from "../../../src/core/database/game/models/Home";
import { Guild } from "../../../src/core/database/game/models/Guild";
import { Player } from "../../../src/core/database/game/models/Player";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import {
	City, CityDataController
} from "../../../src/data/City";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";

async function run(command: ITestCommand, player: Partial<Player>, args: string[] = []): Promise<string> {
	if (!command.execute) {
		throw new Error(`${command.name} has no execute function`);
	}
	return await command.execute(player as Player, args, [], {} as PacketContext);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("createhome", () => {
	let create: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		create = vi.spyOn(Home, "create").mockResolvedValue({} as never);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(CityDataController.instance, "getById").mockImplementation(id => (id === "nowhere" ? undefined : {}) as City);
	});

	it.each([
		["the first level by default", [], 1, "ville_forte"],
		["the asked level and city", ["8", "seawynne"], 8, "seawynne"]
	])("gives a home with %s", async (_case, args, level, cityId) => {
		await run(createHome, { id: 3 }, args);

		expect(create).toHaveBeenCalledExactlyOnceWith({
			ownerId: 3, level, cityId
		});
	});

	it.each([["9"], ["0"], ["1", "nowhere"]])("refuses an unknown level or city (%s %s)", async (...args) => {
		await expect(run(createHome, { id: 3 }, args.filter(arg => arg !== undefined))).rejects.toThrow();
		expect(create).not.toHaveBeenCalled();
	});

	it("keeps the home the player already has", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({} as Home);

		await expect(run(createHome, { id: 3 })).rejects.toThrow("déjà une maison");
		expect(create).not.toHaveBeenCalled();
	});
});

describe("createguild", () => {
	const guild = {
		id: 12, updateLastDailyAt: vi.fn(), save: vi.fn()
	};
	let create: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		create = vi.spyOn(Guild, "create").mockResolvedValue(guild as never);
		vi.spyOn(Guild, "findOne").mockResolvedValue(null);
	});

	it.each([
		["a name of its own by default", [], "Test3"],
		["the asked name", ["Banane"], "Banane"]
	])("makes the player the chief of a guild with %s", async (_case, args, name) => {
		const player = {
			id: 3, guildId: null as unknown as number, save: vi.fn()
		};
		await run(createGuild, player, args);

		expect(create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
			name, chiefId: 3
		}));
		expect(player.guildId).toBe(12);
		expect(player.save).toHaveBeenCalledOnce();
	});

	it("refuses a player already in a guild, a taken name and an invalid name", async () => {
		await expect(run(createGuild, { id: 3 }, ["x"])).rejects.toThrow("pas valide");
		vi.mocked(Guild.findOne).mockResolvedValue(guild as never);
		await expect(run(createGuild, { id: 3 }, ["Banane"])).rejects.toThrow("existe déjà");
		await expect(run(createGuild, {
			id: 3, guildId: 12
		})).rejects.toThrow("déjà dans une guilde");
		expect(create).not.toHaveBeenCalled();
	});
});

describe("revive", () => {
	it("gives back the whole health and forgets the death", async () => {
		const removeEffect = vi.spyOn(TravelTime, "removeEffect").mockResolvedValue();
		const player = {
			deathEffectId: "drunk", deathEffectLostTime: 5, convalescenceNotified: false,
			isDead: () => true, getMaxHealth: () => 85, getHealthValue: () => 85, setHealthNoCheck: vi.fn(), save: vi.fn()
		};
		await run(revive, player);

		expect(removeEffect).toHaveBeenCalledOnce();
		expect(player.setHealthNoCheck).toHaveBeenCalledWith(85);
		expect(player).toMatchObject({
			deathEffectId: null, deathEffectLostTime: 0, convalescenceNotified: true
		});
		expect(player.save).toHaveBeenCalledOnce();
	});

	it("refuses a player alive", async () => {
		await expect(run(revive, { isDead: () => false })).rejects.toThrow("pas mort");
	});
});
