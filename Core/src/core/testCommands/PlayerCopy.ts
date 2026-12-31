import {
	Model, ModelStatic, Sequelize
} from "sequelize";
import Player from "../database/game/models/Player";

/**
 * Models holding the state of a player in rows with their id. The expeditions, the notifications and the guild are left
 * out: they are bound to other rows than the ones of the player
 */
const PLAYER_STATE_MODELS = [
	"DwarfPetsSeen",
	"InventoryInfo",
	"InventorySlot",
	"Material",
	"MissionSlot",
	"PlayerApothecaryQuota",
	"PlayerBadges",
	"PlayerCookingRecipe",
	"PlayerCookingSpecialty",
	"PlayerMissionsInfo",
	"PlayerPlantSlot",
	"PlayerSkyObservation",
	"PlayerSmallEvent",
	"PlayerSpecialItem",
	"PlayerTalismans"
];

const HOME_STATE_MODELS = [
	"HomeChestSlot",
	"HomeGardenSlot",
	"HomePlantStorage"
];

type Row = Record<string, unknown>;

function getModel(sequelize: Sequelize, name: string): ModelStatic<Model> {
	return sequelize.models[name];
}

async function getRows(model: ModelStatic<Model>, ownerKey: string, ownerId: number): Promise<Row[]> {
	return await model.findAll({
		where: { [ownerKey]: ownerId }, raw: true
	}) as unknown as Row[];
}

/**
 * Row without its generated id, given to another owner
 */
function giveRow({
	id: _id, ...row
}: Row, ownerKey: string, ownerId: number): Row {
	return {
		...row, [ownerKey]: ownerId
	};
}

async function replaceRows(model: ModelStatic<Model>, ownerKey: string, {
	sourceId, targetId
}: {
	sourceId: number; targetId: number;
}): Promise<void> {
	const rows = await getRows(model, ownerKey, sourceId);
	await model.destroy({ where: { [ownerKey]: targetId } });
	await model.bulkCreate(rows.map(row => giveRow(row, ownerKey, targetId)));
}

async function deleteHome(sequelize: Sequelize, home: Row): Promise<void> {
	for (const name of HOME_STATE_MODELS) {
		await getModel(sequelize, name).destroy({ where: { homeId: home.id as number } });
	}
	await getModel(sequelize, "Home").destroy({ where: { id: home.id as number } });
}

async function giveHomeCopy(sequelize: Sequelize, home: Row, target: Player): Promise<void> {
	const copiedHome = await getModel(sequelize, "Home").create(giveRow(home, "ownerId", target.id));
	for (const name of HOME_STATE_MODELS) {
		await replaceRows(getModel(sequelize, name), "homeId", {
			sourceId: home.id as number, targetId: copiedHome.get("id") as number
		});
	}
}

async function copyHome(sequelize: Sequelize, source: Player, target: Player): Promise<void> {
	const homeModel = getModel(sequelize, "Home");
	for (const home of await getRows(homeModel, "ownerId", target.id)) {
		await deleteHome(sequelize, home);
	}
	for (const home of await getRows(homeModel, "ownerId", source.id)) {
		await giveHomeCopy(sequelize, home, target);
	}
	await replaceRows(getModel(sequelize, "Apartment"), "ownerId", {
		sourceId: source.id, targetId: target.id
	});
}

/**
 * Give the target a pet of their own, like the one of the source
 */
async function copyPet(sequelize: Sequelize, source: Player, target: Player): Promise<void> {
	const petModel = getModel(sequelize, "PetEntity");
	await getModel(sequelize, "PetExpedition").destroy({ where: { playerId: target.id } });
	const previousPetId = target.petId;
	const pet = source.petId
		? await petModel.findByPk(source.petId, { raw: true }) as unknown as Row | null
		: null;
	const {
		id: _id, ...petState
	} = pet ?? {};
	target.petId = pet ? (await petModel.create(petState)).get("id") as number : null;
	await target.save();
	if (previousPetId) {
		await petModel.destroy({ where: { id: previousPetId } });
	}
}

/**
 * Replace the whole state of a player with a copy of the one of another player, who keeps theirs. The target keeps their
 * account and their guild
 * @param source
 * @param target
 */
export async function copyPlayer(source: Player, target: Player): Promise<void> {
	const { sequelize } = Player;
	if (!sequelize) {
		throw new Error("The game database is not initialized");
	}
	await sequelize.transaction(async () => {
		const {
			id: _id, keycloakId: _keycloakId, guildId: _guildId, guildJoinedAt: _guildJoinedAt, petId: _petId, banned: _banned,
			createdAt: _createdAt, updatedAt: _updatedAt, ...state
		} = source.get({ plain: true });
		target.set(state);
		await target.save();

		for (const name of PLAYER_STATE_MODELS) {
			await replaceRows(getModel(sequelize, name), "playerId", {
				sourceId: source.id, targetId: target.id
			});
		}
		await copyHome(sequelize, source, target);
		await copyPet(sequelize, source, target);
	});
}
