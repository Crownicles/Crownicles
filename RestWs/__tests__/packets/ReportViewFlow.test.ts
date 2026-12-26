import type {CityMobileSnapshot} from "../../../WsPackets/src/fromServer/collectors/families/CityCollectors";
import {describe, expect, it} from "vitest";
import {makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {CommandReportViewRes} from "../../../Lib/src/packets/commands/CommandReportViewPacket";
import {CommandReportEquipmentChangedRes, CommandReportTravelSummaryRes} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {ReactionCollectorBlacksmithEnchantmentTransferReaction, ReactionCollectorCityData, ReactionCollectorEnchanterDisenchantReaction, ReactionCollectorExitCityReaction, ReactionCollectorHomeChestCloseReaction} from "../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {ItemCategory} from "../../../Lib/src/constants/ItemConstants";
import {MainItemDetails} from "../../../Lib/src/types/MainItemDetails";
import {REPORT_CITY_ACTION_RESULTS} from "../../../WsPackets/src/objects/ReportView";
import {ReportCityActionRes} from "../../../WsPackets/src/fromServer/report/ReportViewRes";
import {getServerTranslator} from "../../src/packets/fromServer/FromServerTranslator";
import {ReportCityActionReq, ReportViewReq} from "../../../WsPackets/src/fromClient/ReportViewReq";
import ReportViewClientTranslator from "../../src/packets/fromClient/translators/ReportViewClientTranslator";
import ReportViewServerTranslator from "../../src/packets/fromServer/translators/ReportViewServerTranslator";

const CONTEXT: PacketContext = {keycloakId: "authenticated", frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}};

describe("read-only adventure protocol", () => {
	it("preserves the unstarted state without inventing a travel summary", async () => {
		const result = await ReportViewServerTranslator.view(CONTEXT, makePacket(CommandReportViewRes, {reportReady: true}));
		expect(result.reportReady).toBe(true);
		expect(result.travel).toBeUndefined();
		expect(result.city).toBeUndefined();
	});

	it("ignores a client identity and only forwards a validated city choice", async () => {
		expect(await ReportViewClientTranslator.view(CONTEXT, Object.assign(new ReportViewReq(), {keycloakId: "another-player"}))).toEqual({});
		const actionId = "a".repeat(64);
		expect(await ReportViewClientTranslator.action(CONTEXT, Object.assign(new ReportCityActionReq(), {mapLocationId: 23, actionId, keycloakId: "another-player"}))).toEqual({mapLocationId: 23, actionId});
		expect(() => ReportViewClientTranslator.action(CONTEXT, {mapLocationId: 1.5, actionId})).toThrow("Invalid city location");
		expect(() => ReportViewClientTranslator.action(CONTEXT, {mapLocationId: 23, actionId: "exitCity"})).toThrow("Invalid city action");
	});
	it("transports city choices without a collector identity or expiration", async () => {
		const travel = Object.assign(new CommandReportTravelSummaryRes(), {startMap: {id: 22, type: "fo"}, endMap: {id: 23, type: "ci"}, startTime: 0, arriveTime: 0, nextStopTime: 1, isOnBoat: false, points: {show: true, cumulated: 0}, energy: {show: false, current: 0, max: 0}, isInCity: true});
		const data = Object.assign(new ReactionCollectorCityData(), {mapTypeId: "ci", mapLocationId: 23, availableServices: [], inns: [], shops: [], energy: {current: 100, max: 100}, health: {current: 100, max: 100}, home: {}, apartmentNotary: {ownedApartments: []}});
		const result = await ReportViewServerTranslator.view(CONTEXT, makePacket(CommandReportViewRes, {travel, reportReady: false, city: {data, actions: [{id: "a".repeat(64), reaction: {type: ReactionCollectorExitCityReaction.name, data: {}}}]}}));
		expect(result.city?.data).toMatchObject({type: "city", data: {mapLocationId: 23}});
		expect(result.city?.actions[0].id).toBe("a".repeat(64));
		expect(result.city?.actions[0].reaction.type).toBe("cityExit");
		expect(result.city).not.toHaveProperty("endTime");
		expect(result.city).not.toHaveProperty("id");
		expect(JSON.stringify(result)).not.toContain("authenticated");
	});

	it("answers an action on moved equipment as a stale one, the refreshed city following", async () => {
		const translator = getServerTranslator(CommandReportEquipmentChangedRes.name);
		expect(translator?.protoName).toBe(ReportCityActionRes.wireName);
		const result = await ReportViewServerTranslator.equipmentChanged(CONTEXT, makePacket(CommandReportEquipmentChangedRes, {}));
		expect(result.result).toBe(REPORT_CITY_ACTION_RESULTS.STALE);
	});

	it("lists the free disenchanting of the enchanter, the guaranteed stay points, and names the Discord-only chest close", async () => {
		const enchantedItem = {slot: 0, category: ItemCategory.WEAPON, details: {id: 12, itemLevel: 2} as MainItemDetails, enchantmentId: "attack1", enchantmentType: "damage"};
		const data = Object.assign(new ReactionCollectorCityData(), {
			mapTypeId: "ci", mapLocationId: 23, availableServices: ["enchanter"], energy: {current: 100, max: 100}, health: {current: 100, max: 100}, home: {}, apartmentNotary: {ownedApartments: []},
			minimumCityStayScore: 42,
			enchanter: {
				enchantableItems: [], isInventoryEmpty: false, disenchantableItems: [enchantedItem], unenchantedItemsInOtherSlotCount: 0,
				enchantmentId: "defense1", enchantmentType: "defense", enchantmentSlot: ItemCategory.ARMOR, enchantmentCost: {money: 100, gems: 2},
				mageReduction: false, playerMoney: 500, playerGems: 3
			}
		});
		const result = await ReportViewServerTranslator.view(CONTEXT, makePacket(CommandReportViewRes, {reportReady: false, city: {data, actions: [
			{id: "b".repeat(64), reaction: {type: ReactionCollectorEnchanterDisenchantReaction.name, data: {slot: 0, itemCategory: ItemCategory.WEAPON}}},
			{id: "c".repeat(64), reaction: {type: ReactionCollectorHomeChestCloseReaction.name, data: {}}}
		]}}));
		expect(result.city?.actions.map(action => action.reaction)).toEqual([
			{type: "cityEnchanterDisenchant", data: {slot: 0, itemCategory: ItemCategory.WEAPON}},
			{type: "homeChestClose", data: {}}
		]);
		expect(result.city?.data).toMatchObject({type: "city", data: {snapshot: {
			minimumCityStayScore: 42,
			enchanter: {disenchantableItems: [{slot: 0, itemId: 12, itemCategory: ItemCategory.WEAPON, itemLevel: 2, enchantmentId: "attack1", enchantmentType: "damage"}]}
		}}});
		expect(result.city?.data.data).not.toHaveProperty("snapshot.enchanter.isInventoryEmpty");
	});

	it("offers the blacksmith's enchantment transfers, each source with the bare equipments that can receive it and their price", async () => {
		const source = {
			slot: 0, category: ItemCategory.WEAPON, details: {id: 12, itemLevel: 2} as MainItemDetails, enchantmentId: "attack1", enchantmentType: "damage",
			targets: [{slot: 2, details: {id: 7, itemLevel: 1} as MainItemDetails, cost: 3000, canAfford: false}]
		};
		const data = Object.assign(new ReactionCollectorCityData(), {
			mapTypeId: "ci", mapLocationId: 23, availableServices: ["blacksmith"], energy: {current: 100, max: 100}, health: {current: 100, max: 100}, home: {}, apartmentNotary: {ownedApartments: []},
			blacksmith: {upgradeableItems: [], enchantmentTransfers: [source], beyondReachItems: [], playerMoney: 500}
		});
		const result = await ReportViewServerTranslator.view(CONTEXT, makePacket(CommandReportViewRes, {reportReady: false, city: {data, actions: [
			{id: "d".repeat(64), reaction: {type: ReactionCollectorBlacksmithEnchantmentTransferReaction.name, data: {itemCategory: ItemCategory.WEAPON, sourceSlot: 0, targetSlot: 2}}}
		]}}));
		expect(result.city?.actions[0].reaction).toEqual({type: "cityBlacksmithEnchantmentTransfer", data: {itemCategory: ItemCategory.WEAPON, sourceSlot: 0, targetSlot: 2}});
		expect(result.city?.data).toMatchObject({data: {snapshot: {blacksmith: {playerMoney: 500, enchantmentTransfers: [{
			slot: 0, itemId: 12, itemCategory: ItemCategory.WEAPON, itemLevel: 2, enchantmentId: "attack1", enchantmentType: "damage",
			targets: [{slot: 2, itemId: 7, itemCategory: ItemCategory.WEAPON, itemLevel: 1, cost: 3000, canAfford: false}]
		}]}}}});
	});
	it("shows what an upgrade brings when Core says it, and leaves it out otherwise", async () => {
		const stat = (baseValue: number, upgradeValue: number): MainItemDetails["attack"] => ({baseValue, upgradeValue, maxValue: 100});
		const details = {id: 12, rarity: 2, itemCategory: ItemCategory.WEAPON, itemLevel: 0, attack: stat(24, 0), defense: stat(0, 0), speed: stat(0, 0)} as MainItemDetails;
		const nextDetails = {...details, itemLevel: 1, attack: stat(24, 3)};
		const upgrade = {slot: 0, category: ItemCategory.WEAPON, details, nextLevel: 1, upgradeCost: 41, requiredMaterials: [], missingMaterialsCost: 0, hasAllMaterials: true, canUpgrade: true, canBuyAndUpgrade: false};
		const data = Object.assign(new ReactionCollectorCityData(), {
			mapTypeId: "ci", mapLocationId: 23, availableServices: ["blacksmith"], energy: {current: 100, max: 100}, health: {current: 100, max: 100}, home: {}, apartmentNotary: {ownedApartments: []},
			blacksmith: {upgradeableItems: [{...upgrade, nextDetails}, {...upgrade, slot: 1}], enchantmentTransfers: [], beyondReachItems: [], playerMoney: 500}
		});
		const result = await ReportViewServerTranslator.view(CONTEXT, makePacket(CommandReportViewRes, {reportReady: false, city: {data, actions: []}}));
		const {snapshot} = (result.city?.data as {data: {snapshot: CityMobileSnapshot}}).data;
		const [announced, unannounced] = snapshot.blacksmith!.upgradeableItems;
		expect(announced.gain).toEqual({current: details, upgraded: nextDetails});
		expect(unannounced).not.toHaveProperty("gain");
	});
});
