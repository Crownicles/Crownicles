import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { DailyMission as DailyMissionType } from "../../src/core/database/game/models/DailyMission";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { InventorySlot as InventorySlotType } from "../../src/core/database/game/models/InventorySlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { COOKED_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";
import {
	ItemCategory, ItemNature
} from "../../../Lib/src/constants/ItemConstants";
import { InventoryConstants } from "../../../Lib/src/constants/InventoryConstants";

type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type CookedRemediesModule = typeof import("../../src/core/alterations/CookedRemedies");
type PlayerAlterationEndedPacketModule = typeof import("../../../Lib/src/packets/events/PlayerAlterationEndedPacket");
type HealthAffectedModule = typeof import("../../../Lib/src/packets/events/PlayerHealthAffectedPacket");
type CommandDrinkPacketModule = typeof import("../../../Lib/src/packets/commands/CommandDrinkPacket");
type ItemUtilsModule = typeof import("../../src/core/utils/ItemUtils");
type PotionModule = typeof import("../../src/data/Potion");
type DoctorModule = typeof import("../../src/core/report/ReportCityDoctorService");
type CityModule = typeof import("../../src/data/City");
type ReportModule = typeof import("../../../Lib/src/packets/commands/CommandReportPacket");
type RecipeModule = typeof import("../../src/core/database/game/models/PlayerCookingRecipe");
type SlotsModule = typeof import("../../src/core/database/game/models/InventorySlot");
type CampaignModule = typeof import("../../src/data/Campaign");

const HOUR_MS = 3_600_000;
const N_CONCURRENT = 5;
const REMEDY_SLOT = 1;

/**
 * A remedy chosen several times at once (button mashing, or the « Se soigner » menu next to /drink) is drunk under the
 * player and missions locks: the affection is cured once, by one remedy, counted and told once, and the other drinks
 * are refused since nothing is left to cure
 */
describe("a remedy drunk several times at once", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let InventorySlot: ModelStatic<InventorySlotType>;
	let playerMod: PlayerModelModule;
	let alterations: PlayerAlterationsModule;
	let remedies: CookedRemediesModule;
	let endedPacketModule: PlayerAlterationEndedPacketModule;
	let drinkPacketModule: CommandDrinkPacketModule;

	beforeAll(async () => {
		env = await setupCoreForTests("remedydrinkrace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		DailyMission = env.crownicles.gameDatabase.sequelize.models.DailyMission as ModelStatic<DailyMissionType>;
		MissionSlot = env.crownicles.gameDatabase.sequelize.models.MissionSlot as ModelStatic<MissionSlotType>;
		InventorySlot = env.crownicles.gameDatabase.sequelize.models.InventorySlot as ModelStatic<InventorySlotType>;
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		alterations = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		remedies = loadProductionModule<CookedRemediesModule>("core/alterations/CookedRemedies");
		endedPacketModule = loadProductionModule<PlayerAlterationEndedPacketModule>("../../Lib/src/packets/events/PlayerAlterationEndedPacket");
		drinkPacketModule = loadProductionModule<CommandDrinkPacketModule>("../../Lib/src/packets/commands/CommandDrinkPacket");
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await DailyMission.destroy({ truncate: true, force: true });
			await MissionSlot.destroy({ truncate: true, force: true });
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await InventorySlot.destroy({ truncate: true, force: true });
			await env.crownicles.gameDatabase.sequelize.models.PlayerCookingRecipe.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await DailyMission.create({
			id: 0,
			missionId: "doReports",
			missionObjective: 100,
			missionVariant: 0,
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0,
			lastDate: new Date()
		});
	});

	async function createSickPlayerWithTwoDoses(potionId: number): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId: "remedy-drink-race",
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.SICK.id,
			affectionStartDate: new Date(now - HOUR_MS),
			affectionEndDate: new Date(now + HOUR_MS),
			affectionLastsUntilTrigger: true
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await MissionSlot.create({
			playerId: player.id,
			missionId: "recoverAlteration",
			missionVariant: 0,
			missionObjective: 100,
			numberDone: 0,
			expiresAt: new Date(now + HOUR_MS),
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0
		});
		await InventorySlot.bulkCreate([0, REMEDY_SLOT].map(slot => ({
			playerId: player.id,
			slot,
			itemCategory: ItemCategory.POTION,
			itemId: potionId,
			itemLevel: 0,
			itemEnchantmentId: null
		})));
		return player;
	}

	it("charges once for a fusion, restores all health and leaves the bed and meal untouched", async () => {
		const { handleDoctorReaction } = loadProductionModule<DoctorModule>("core/report/ReportCityDoctorService");
		const { CityDataController } = loadProductionModule<CityModule>("data/City");
		const { CommandReportDoctorRes, CommandReportCityOfferChangedRes } = loadProductionModule<ReportModule>("../../Lib/src/packets/commands/CommandReportPacket");
		const city = CityDataController.instance.getById("ville_forte");
		if (!city) {
			throw new Error("Missing Ville Forte");
		}
		const player = await createSickPlayerWithTwoDoses(remedies.getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA).id);
		await player.update({
			insideCity: true, mapLinkId: 11, money: 2000, level: 30, health: 5, affectionId: Effect.INFECTED_WOUND.id
		});
		await player.reload();
		const bed = player.lastBedUsedAt;
		const meal = player.lastMealAt;
		const offer = {
			mapLocationId: 10,
			doctorPrice: 700,
			health: { current: 5, max: player.getMaxHealth() },
			affectionSheet: {
				affectionId: player.affectionId, endTime: player.affectionEndDate?.valueOf() ?? 0, effects: [], remedies: []
			}
		};
		const answers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const packets: CrowniclesPacket[] = [];
			await handleDoctorReaction(player, city, offer, packets);
			return packets;
		}));
		await player.reload();
		expect(player.money).toBe(1300);
		expect(player.health).toBe(player.getMaxHealth());
		expect(player.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(player.affectionLastsUntilTrigger).toBe(false);
		expect(player.lastBedUsedAt).toEqual(bed);
		expect(player.lastMealAt).toEqual(meal);
		expect(answers.flat().filter(p => p instanceof CommandReportDoctorRes)).toMatchObject([{
			moneySpent: 700, health: player.health, curedAffectionId: Effect.INFECTED_WOUND.id
		}]);
		expect(answers.flat().filter(p => p instanceof CommandReportCityOfferChangedRes)).toHaveLength(N_CONCURRENT - 1);
	});

	it("reserves a pocket, defers excess first doses and claims each exactly once across concurrent requests", async () => {
		const { PlayerCookingRecipe } = loadProductionModule<RecipeModule>("core/database/game/models/PlayerCookingRecipe");
		const { InventorySlots } = loadProductionModule<SlotsModule>("core/database/game/models/InventorySlot");
		const { PotionDataController } = loadProductionModule<PotionModule>("data/Potion");
		const standard = PotionDataController.instance.getById(1);
		if (!standard) {
			throw new Error("Missing health potion 1");
		}
		const player = await Player.create({ keycloakId: "discovery-race" });
		expect(await player.giveItem(standard)).toBe(true);
		expect(await player.giveItem(standard)).toBe(false);
		const discoveries = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () =>
			PlayerCookingRecipe.discoverRecipe(player, "remedy_hot_soup")));
		expect(discoveries.filter(Boolean)).toHaveLength(1);
		const soup = remedies.getRemedyPotion(COOKED_REMEDIES.HOT_SOUP);
		const balm = remedies.getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		expect(await InventorySlots.getOfPlayer(player.id)).not.toContainEqual(expect.objectContaining({ itemId: soup.id }));
		expect(await InventorySlots.getOfPlayer(player.id, true)).toContainEqual(expect.objectContaining({
			slot: InventoryConstants.REMEDY_POCKET, itemId: soup.id
		}));
		await PlayerCookingRecipe.discoverRecipe(player, "remedy_healing_balm");
		await PlayerCookingRecipe.collectFirstDoses(player.id);
		expect(await PlayerCookingRecipe.pendingDoseCount(player.id)).toBe(1);
		expect(await InventorySlots.removePotionIfHeld(player.id, InventoryConstants.REMEDY_POCKET, soup.id)).toBe(true);
		await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => PlayerCookingRecipe.collectFirstDoses(player.id)));
		expect(await PlayerCookingRecipe.pendingDoseCount(player.id)).toBe(0);
		expect(await InventorySlots.removePotionIfHeld(player.id, InventoryConstants.REMEDY_POCKET, balm.id)).toBe(true);
		expect(await PlayerCookingRecipe.discoverRecipe(player, "remedy_healing_balm")).toBe(false);
		await PlayerCookingRecipe.collectFirstDoses(player.id);
		expect((await InventorySlots.getOfPlayer(player.id, true)).filter(slot => slot.isPotion())).toMatchObject([
			{ slot: 0, itemId: standard.id }
		]);
	});

	it("fills the last pocket with a useful fusion treatment and awards havePotions only once", async () => {
		const { PlayerCookingRecipe } = loadProductionModule<RecipeModule>("core/database/game/models/PlayerCookingRecipe");
		const campaign = loadProductionModule<CampaignModule>("data/Campaign").CampaignData.getMissions();
		const index = campaign.findIndex(mission => mission.missionId === "havePotions");
		const { id: playerId } = await Player.create({
			keycloakId: "pending-fusion-dose",
			level: 30,
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.ASTRAY.id,
			affectionEndDate: new Date(Date.now() + HOUR_MS)
		});
		await PlayerMissionsInfo.create({
			playerId,
			campaignBlob: "1".repeat(index) + "0".repeat(campaign.length - index),
			campaignProgression: index + 1
		});
		await MissionSlot.create({
			...campaign[index], playerId, expiresAt: null, numberDone: 1, pointsToWin: 0
		});
		await InventorySlot.create({
			playerId, itemCategory: ItemCategory.POTION, slot: 0, itemId: 1, itemLevel: 0
		});
		await PlayerCookingRecipe.bulkCreate(["remedy_healing_balm", "remedy_moon_infusion"].map(recipeId => ({
			playerId, recipeId, firstDosePending: 1
		})));

		const responses = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const response: CrowniclesPacket[] = [];
			await PlayerCookingRecipe.collectFirstDoses(playerId, response);
			return response;
		}));

		expect(await InventorySlot.findOne({ where: { playerId, slot: InventoryConstants.REMEDY_POCKET } })).toMatchObject({
			itemId: remedies.getRemedyPotion(COOKED_REMEDIES.MOON_INFUSION).id
		});
		expect(await PlayerCookingRecipe.findAll({ where: { playerId, firstDosePending: 1 } })).toMatchObject([{ recipeId: "remedy_healing_balm" }]);
		expect(await PlayerMissionsInfo.findByPk(playerId)).toMatchObject({
			campaignProgression: index + 2, gems: campaign[index].gemsToWin
		});
		expect(responses.flat().filter(packet => packet.constructor.name === "MissionsCompletedPacket")).toMatchObject([{
			missions: [{ missionId: "havePotions", numberDone: 2 }],
			nextCampaignMission: { missionId: campaign[index + 1].missionId }
		}]);
	});

	it.each([true, false])("reports the reduced healing and timer together without a second notice (stored: %s)", async stored => {
		const { drinkHealthPotion } = loadProductionModule<ItemUtilsModule>("core/utils/ItemUtils");
		const { PotionDataController } = loadProductionModule<PotionModule>("data/Potion");
		const { PlayerHealthAffectedPacket } = loadProductionModule<HealthAffectedModule>("../../Lib/src/packets/events/PlayerHealthAffectedPacket");
		const potion = PotionDataController.instance.getById(1);
		if (!potion) {
			throw new Error("Missing health potion 1");
		}
		const player = await createSickPlayerWithTwoDoses(potion.id);
		await player.update({ health: 5, level: 100 });
		const response: CrowniclesPacket[] = [];
		await drinkHealthPotion(response, potion, player, stored ? REMEDY_SLOT : undefined);
		await player.reload();
		expect(player.health).toBe(32);
		expect(response.filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes)).toMatchObject([{
			value: 27,
			healthAffectionShare: { affectionId: Effect.SICK.id, nominal: 53 },
			relief: { id: Effect.SICK.id, minutesSaved: 53, pendingTrigger: Effect.SICK.minimumDurationTrigger }
		}]);
		expect(response.some(packet => packet instanceof PlayerHealthAffectedPacket)).toBe(false);
	});

	it.each([true, false])("removes the entire timer even at full HP, preserving any pending trigger (%s)", async pending => {
		const { drinkHealthPotion } = loadProductionModule<ItemUtilsModule>("core/utils/ItemUtils");
		const { PotionDataController } = loadProductionModule<PotionModule>("data/Potion");
		const potion = PotionDataController.instance.getById(1);
		if (!potion) {
			throw new Error("Missing health potion 1");
		}
		const player = await createSickPlayerWithTwoDoses(potion.id);
		await player.update({
			health: player.getMaxHealth(), affectionEndDate: new Date(Date.now() + HOUR_MS / 2),
			affectionLastsUntilTrigger: pending, affectionEndPending: true
		});
		const response: CrowniclesPacket[] = [];
		await drinkHealthPotion(response, potion, player, REMEDY_SLOT);
		await player.reload();
		expect(player.health).toBe(player.getMaxHealth());
		expect(player.affectionId).toBe(pending ? Effect.SICK.id : Effect.NO_EFFECT.id);
		expect(await InventorySlot.count({ where: { playerId: player.id, itemId: potion.id } })).toBe(1);
		const drinks = response.filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes);
		expect(drinks).toMatchObject([{ value: 0 }]);
		expect(drinks[0].healthAffectionShare).toBeUndefined();
		if (pending) {
			expect(player.affectionEndDate?.valueOf()).toBeLessThanOrEqual(Date.now());
			expect(drinks[0].relief).toMatchObject({ pendingTrigger: Effect.SICK.minimumDurationTrigger });
		}
		else {
			expect(player.affectionEndDate).toBeNull();
			expect(drinks[0].relief).toMatchObject({ id: Effect.SICK.id, ended: true });
		}
		expect(response.some(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket)).toBe(false);
		const mission = await MissionSlot.findOne({ where: { playerId: player.id, missionId: "recoverAlteration" } });
		expect(mission?.numberDone).toBe(pending ? 0 : 1);
	});

	it("uses a single health potion once at the healing cap and keeps the event condition", async () => {
		const { drinkHealthPotion } = loadProductionModule<ItemUtilsModule>("core/utils/ItemUtils");
		const { PotionDataController } = loadProductionModule<PotionModule>("data/Potion");
		const potion = PotionDataController.instance.getById(1);
		if (!potion) {
			throw new Error("Missing health potion 1");
		}
		const end = new Date(Date.now() + HOUR_MS);
		const player = await Player.create({
			keycloakId: "injured",
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.INJURED.id,
			affectionStartDate: new Date(),
			affectionEndDate: end,
			affectionLastsUntilTrigger: true,
			affectionEndPending: true
		});
		const health = Math.floor(player.getMaxHealth() / 2);
		await player.update({ health });
		await PlayerMissionsInfo.create({ playerId: player.id });
		await InventorySlot.create({
			playerId: player.id, itemCategory: ItemCategory.POTION, slot: REMEDY_SLOT, itemId: potion.id, itemLevel: 0
		});
		await player.reload();
		const oldEnd = player.affectionEndDate?.valueOf();
		if (!oldEnd) {
			throw new Error("The injury has no end date");
		}
		const responses = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const caller = await playerMod.Player.findByPk(player.id, { rejectOnEmpty: true });
			const response: CrowniclesPacket[] = [];
			await drinkHealthPotion(response, potion, caller, REMEDY_SLOT);
			return response;
		}));
		const newEnd = oldEnd - potion.power * 60_000;
		const drinks = responses.flat().filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes);
		expect(drinks).toMatchObject([{
			value: 0,
			relief: { id: Effect.INJURED.id, minutesSaved: potion.power, endTime: newEnd }
		}]);
		expect(responses.flat().filter(packet => packet instanceof drinkPacketModule.CommandDrinkCancelDrink)).toHaveLength(N_CONCURRENT - 1);
		await player.reload();
		expect(player.health).toBe(health);
		expect(player.affectionEndDate?.valueOf()).toBe(newEnd);
		expect(player.affectionLastsUntilTrigger).toBe(true);
		expect(await InventorySlot.count({ where: { playerId: player.id, itemId: potion.id } })).toBe(0);
	});

	it("advances the trip once for a time potion chosen several times at once", async () => {
		const { consumePotion } = loadProductionModule<ItemUtilsModule>("core/utils/ItemUtils");
		const { PotionDataController } = loadProductionModule<PotionModule>("data/Potion");
		const potion = PotionDataController.instance.getAllValues().find(({ nature }) => nature === ItemNature.TIME_SPEEDUP);
		if (!potion) {
			throw new Error("Missing time potion");
		}
		const player = await createSickPlayerWithTwoDoses(potion.id);
		await player.update({
			mapLinkId: 1, startTravelDate: new Date(Date.now() - HOUR_MS)
		});
		await player.reload();
		const start = player.startTravelDate.valueOf();
		const affectionEnd = player.affectionEndDate?.valueOf() ?? 0;
		const callers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () =>
			playerMod.Player.findByPk(player.id, { rejectOnEmpty: true })));

		const responses = await runAllOrThrow(callers.map(async caller => {
			const response: CrowniclesPacket[] = [];
			await consumePotion(response, potion, caller, REMEDY_SLOT);
			return response;
		}));

		await player.reload();
		expect(start - player.startTravelDate.valueOf()).toBe(potion.power * 60_000);
		expect(affectionEnd - (player.affectionEndDate?.valueOf() ?? 0)).toBe(potion.power * 60_000);
		expect(await InventorySlot.count({ where: { playerId: player.id, itemId: potion.id } })).toBe(1);
		expect(responses.flat().filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes)).toHaveLength(1);
		expect(responses.flat().filter(packet => packet instanceof drinkPacketModule.CommandDrinkCancelDrink)).toHaveLength(N_CONCURRENT - 1);
	});

	it.each([1, 2])("spends exactly %i balm dose(s) even when the same injury treatment races", async doses => {
		const potion = remedies.getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		const player = await createSickPlayerWithTwoDoses(potion.id);
		await player.update({ affectionId: Effect.INJURED.id });
		await player.reload();
		const deadline = player.affectionEndDate;
		const callers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () =>
			playerMod.Player.findByPk(player.id, { rejectOnEmpty: true })));
		const responses: CrowniclesPacket[][] = callers.map(() => []);
		await runAllOrThrow(callers.map((caller, index) => alterations.runUnderAlterationsLock(caller, locked =>
			remedies.drinkRemedyUnderLock(locked, {
				potion, slot: REMEDY_SLOT, expectedAffectionId: Effect.INJURED.id, ...doses === 2 ? { secondSlot: 0 } : {}
			}, { response: responses[index], notify: true }))));
		await player.reload();
		expect(player.affectionId).toBe(doses === 1 ? Effect.HURT.id : Effect.NO_EFFECT.id);
		expect(player.affectionEndDate).toEqual(doses === 1 ? deadline : null);
		expect(await InventorySlot.count({ where: { playerId: player.id, itemId: potion.id } })).toBe(2 - doses);
		expect(responses.flat().filter(p => p instanceof drinkPacketModule.CommandDrinkPacketRes)).toMatchObject([{ remedyDoses: doses }]);
		expect(responses.flat().filter(p => p instanceof endedPacketModule.PlayerAlterationEndedPacket)).toHaveLength(1);
	});

	it("does not consume the first balm when the second dose is gone or the injury changed", async () => {
		const potion = remedies.getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		const player = await createSickPlayerWithTwoDoses(potion.id);
		await player.update({ affectionId: Effect.INJURED.id });
		await InventorySlot.destroy({ where: { playerId: player.id, slot: REMEDY_SLOT } });
		const response: CrowniclesPacket[] = [];
		await alterations.runUnderAlterationsLock(player, locked => remedies.drinkRemedyUnderLock(locked, {
			potion, slot: 0, secondSlot: REMEDY_SLOT, expectedAffectionId: Effect.INJURED.id
		}, { response, notify: true }));
		await player.reload();
		expect(player.affectionId).toBe(Effect.INJURED.id);
		await player.update({ affectionId: Effect.HURT.id });
		await alterations.runUnderAlterationsLock(player, locked => remedies.drinkRemedyUnderLock(locked, {
			potion, slot: 0, expectedAffectionId: Effect.INJURED.id
		}, { response, notify: true }));
		expect(response).toEqual([expect.any(drinkPacketModule.CommandDrinkCancelDrink), expect.any(drinkPacketModule.CommandDrinkCancelDrink)]);
		expect(await InventorySlot.count({ where: { playerId: player.id, itemId: potion.id } })).toBe(1);
	});

	it("cures the affection exactly once, with a single remedy", async () => {
		const herbalTea = remedies.getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA);
		const player = await createSickPlayerWithTwoDoses(herbalTea.id);
		const drinkers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => playerMod.Player.findByPk(player.id))) as PlayerType[];
		const responses: CrowniclesPacket[][] = drinkers.map(() => []);

		await runAllOrThrow(drinkers.map((drinker, index) => alterations.runUnderAlterationsLock(drinker, locked => remedies.drinkRemedyUnderLock(locked, {
			slot: REMEDY_SLOT,
			potion: herbalTea
		}, {
			response: responses[index],
			notify: true
		}))));

		const fresh = await Player.findByPk(player.id);
		expect(fresh?.affectionId).toBe(Effect.NO_EFFECT.id);
		const heldTeas = await InventorySlot.count({
			where: {
				playerId: player.id, itemCategory: ItemCategory.POTION, itemId: herbalTea.id
			}
		});
		expect(heldTeas).toBe(1);
		const mission = await MissionSlot.findOne({
			where: {
				playerId: player.id, missionId: "recoverAlteration"
			}
		});
		expect(mission?.numberDone).toBe(1);
		const packets = responses.flat();
		expect(packets.filter(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket)).toHaveLength(1);
		expect(packets.filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes)).toHaveLength(1);
		expect(packets.filter(packet => packet instanceof drinkPacketModule.CommandDrinkUselessRemedy)).toHaveLength(N_CONCURRENT - 1);
	});
});
