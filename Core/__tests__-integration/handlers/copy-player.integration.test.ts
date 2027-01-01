import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type {
	Model, ModelStatic
} from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";

type PlayerCopyModule = typeof import("../../src/core/testCommands/PlayerCopy");
type Row = Record<string, unknown>;

/**
 * The copy of a player must be complete, without taking anything from the copied player
 */
describe("copy of a player", () => {
	let env: CoreTestEnvironment;
	let models: Record<string, ModelStatic<Model>>;
	let copyPlayer: PlayerCopyModule["copyPlayer"];

	beforeAll(async () => {
		env = await setupCoreForTests("copyplayer");
		models = env.crownicles.gameDatabase.sequelize.models as Record<string, ModelStatic<Model>>;
		({ copyPlayer } = loadProductionModule<PlayerCopyModule>("core/testCommands/PlayerCopy"));
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function createPlayer(keycloakId: string, level: number, petTypeId: number, homeLevel: number, itemId: number): Promise<PlayerType> {
		const pet = await models.PetEntity.create({
			typeId: petTypeId, sex: "m", nickname: keycloakId, lovePoints: 50
		});
		const guild = await models.Guild.create({
			name: keycloakId, chiefId: 1
		});
		const player = await models.Player.create({
			keycloakId, level, money: level * 100, petId: pet.get("id"), guildId: guild.get("id")
		}) as PlayerType;
		await models.InventorySlot.create({
			playerId: player.id, itemCategory: 0, itemId, slot: 0
		});
		await models.Material.create({
			playerId: player.id, materialId: itemId, quantity: level
		});
		const home = await models.Home.create({
			ownerId: player.id, cityId: "ville_forte", level: homeLevel
		});
		await models.HomePlantStorage.create({
			homeId: home.get("id"), plantId: 1, quantity: homeLevel
		});
		return player;
	}

	async function stateOf(playerId: number): Promise<Row> {
		const player = await models.Player.findByPk(playerId, { raw: true }) as unknown as Row;
		const home = await models.Home.findOne({
			where: { ownerId: playerId }, raw: true
		}) as unknown as Row;
		const find = async (model: string, where: Row, attributes: string[]): Promise<unknown> => await models[model].findAll({
			where, attributes, raw: true
		});
		return {
			level: player.level,
			money: player.money,
			pet: await find("PetEntity", { id: player.petId }, ["typeId", "nickname", "lovePoints"]),
			inventory: await find("InventorySlot", { playerId }, ["itemCategory", "itemId", "slot"]),
			materials: await find("Material", { playerId }, ["materialId", "quantity"]),
			homeLevel: home.level,
			plants: await find("HomePlantStorage", { homeId: home.id }, ["plantId", "quantity"])
		};
	}

	it("gives the whole state of the source to the target, twice in a row, and leaves the source untouched", async () => {
		const source = await createPlayer("source", 50, 7, 6, 12);
		const target = await createPlayer("target", 3, 2, 1, 4);
		const { guildId, petId } = target;
		const sourceState = await stateOf(source.id);

		await copyPlayer(source, target);
		await copyPlayer(source, target);

		expect(await stateOf(target.id)).toEqual(sourceState);
		expect(await stateOf(source.id)).toEqual(sourceState);
		const copied = await models.Player.findByPk(target.id, { raw: true }) as unknown as Row;
		expect(copied).toMatchObject({
			keycloakId: "target", guildId
		});
		expect(copied.petId).not.toBe(source.petId);
		expect(await models.PetEntity.findByPk(petId as number)).toBeNull();
	});
});
