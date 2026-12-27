import {
	beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	readdirSync, readFileSync
} from "node:fs";
import { resolve } from "node:path";
import type { City } from "../../../Core/src/data/City";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import "../../src/packetHandlers/handlers/ReactionCollectorHandlers";
import {
	ButtonBuilder, ButtonStyle, ContainerBuilder, ReactionCollector, SectionBuilder, SeparatorBuilder, TextDisplayBuilder
} from "discord.js";
import { CrowniclesNestedMenus } from "../../src/messages/CrowniclesNestedMenus";
import { DiscordCache } from "../../src/bot/DiscordCache";
import { PacketUtils } from "../../src/utils/PacketUtils";
import {
	ReactionCollectorCity, ReactionCollectorCityData, ReactionCollectorRoyalBlacksmithVeilSettingReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { ReactionCollectorReactPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorShop } from "../../../Lib/src/packets/interaction/ReactionCollectorShop";
import { APOTHECARY_REMEDY_SHOP_ITEMS } from "../../../Lib/src/utils/ApothecaryUtils";
import { APOTHECARY_CUSTOMER_RANKS } from "../../../Lib/src/constants/ShopConstants";
import { CITY_SERVICES } from "../../../Lib/src/constants/CityServiceConstants";
import { LANGUAGE } from "../../../Lib/src/Language";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { ItemEnchantment } from "../../../Lib/src/types/ItemEnchantment";
import { HomeLevel } from "../../../Lib/src/types/HomeLevel";
import { asMilliseconds } from "../../../Lib/src/utils/TimeUtils";
import { MapLocationConstants } from "../../../Lib/src/constants/MapLocationConstants";
import { ReportCityMenuIds } from "../../src/commands/player/report/ReportCityMenuConstants";
import { HomeMenuIds } from "../../src/commands/player/report/home";
import { ScrapDealerMenuIds } from "../../src/commands/player/report/scrapDealer/ScrapDealerMenuConstants";
import { RoyalBlacksmithMenuIds } from "../../src/commands/player/report/royalBlacksmith/RoyalBlacksmithMenuConstants";
import { CITY_SHOP_CUSTOM_IDS } from "../../src/utils/cityShop/CityShopViews";
import {
	clickOn, collectorPacket, componentsOf, dispatch, FakeInteraction, fakeClick, fakeCommand, lastMessage, latestCollector, renderedText,
	sentPackets, setupRendering, singleMessage
} from "../mocks/DiscordRenderHarness";
import { messageComponentCount } from "../mocks/DiscordComponentLimits";

beforeAll(() => {
	setupRendering();
});

beforeEach(() => {
	vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
});

type CityOverrides = Partial<ReactionCollectorCityData>;

function cityData(overrides: CityOverrides = {}): ReactionCollectorCityData {
	return {
		mapTypeId: MapLocationConstants.TYPES.VILLAGE,
		mapLocationId: 6,
		availableServices: [],
		inns: [
			{
				innId: "lordInn",
				meals: [
					{
						mealId: "breadAndCheese", price: 50, energy: 350
					},
					{
						mealId: "stew", price: 70, energy: 520
					}
				],
				rooms: [
					{
						roomId: "simpleRoom", price: 500, health: 14
					}
				]
			}
		],
		shops: [],
		energy: {
			current: 40, max: 100
		},
		health: {
			current: 80, max: 120
		},
		home: {},
		apartmentNotary: { ownedApartments: [] },
		...overrides
	} as ReactionCollectorCityData;
}

const WEAPON = {
	slot: 0,
	category: ItemCategory.WEAPON,
	details: {
		id: 1,
		rarity: 4,
		itemCategory: ItemCategory.WEAPON,
		itemLevel: 0,
		attack: {
			baseValue: 30, upgradeValue: 0, maxValue: Infinity
		},
		defense: {
			baseValue: 0, upgradeValue: 0, maxValue: Infinity
		},
		speed: {
			baseValue: 0, upgradeValue: 0, maxValue: Infinity
		}
	}
};

function enchanter(): NonNullable<ReactionCollectorCityData["enchanter"]> {
	return {
		enchantableItems: [WEAPON],
		isInventoryEmpty: false,
		disenchantableItems: [
			{
				...WEAPON,
				slot: 1,
				enchantmentId: ItemEnchantment.PVE_ATTACK_1.id,
				enchantmentType: ItemEnchantment.PVE_ATTACK_1.kind.type.id
			}
		],
		unenchantedItemsInOtherSlotCount: 0,
		enchantmentId: ItemEnchantment.PVP_ATTACK_1.id,
		enchantmentType: ItemEnchantment.PVP_ATTACK_1.kind.type.id,
		enchantmentSlot: ItemCategory.WEAPON,
		enchantmentCost: {
			money: 1000, gems: 5
		},
		mageReduction: false,
		playerMoney: 4000,
		playerGems: 10
	};
}

/**
 * Collector following Core's deadline of each displayed city, which never handles clicks
 */
const lifecycleCollectors = new WeakMap<FakeInteraction, ReactionCollector>();

async function openCity(overrides: CityOverrides = {}, lng = LANGUAGE.FRENCH): Promise<FakeInteraction> {
	const {
		interaction, context
	} = fakeCommand("Citizen", lng);
	await dispatch(context, collectorPacket(new ReactionCollectorCity(cityData(overrides))));
	const lifecycle = interaction.collectors.at(-1);
	expect(lifecycle).toBeDefined();
	lifecycleCollectors.set(interaction, lifecycle as ReactionCollector);
	return interaction;
}

/**
 * Collector of the menu currently displayed: the city menus replace their collector on each navigation
 */
function menuCollector(interaction: FakeInteraction): ReactionCollector {
	const collectors = interaction.collectors.filter(collector => !collector.ended && collector !== lifecycleCollectors.get(interaction));
	const current = collectors.at(-1);
	expect(current).toBeDefined();
	return current as ReactionCollector;
}

function customIds(interaction: FakeInteraction): (string | undefined)[] {
	return componentsOf(lastMessage(interaction)).map(component => component.custom_id);
}

async function click(interaction: FakeInteraction, customId: string): Promise<void> {
	await clickOn(menuCollector(interaction), fakeClick(interaction.user, customId));
}

function sentReactionTypes(city: ReactionCollectorCity): string[] {
	const packet = collectorPacket(city);
	return sentPackets(ReactionCollectorReactPacket).map(reaction => packet.reactions[reaction.packet.reactionIndex].type);
}

type CityResource = Pick<City, "maps" | "services" | "inns" | "shops">;
const resources = resolve(__dirname, "../../../Core/resources");
const cities = readdirSync(resolve(resources, "cities")).filter(file => file.endsWith(".json")).map(file => {
	const city: CityResource = JSON.parse(readFileSync(resolve(resources, "cities", file), "utf8"));
	return { file, city };
});

function crowdedCity(city: CityResource): ReactionCollectorCityData {
	const mapLocationId = city.maps[0];
	const location = JSON.parse(readFileSync(resolve(resources, "mapLocations", `${mapLocationId}.json`), "utf8"));
	return cityData({
		mapLocationId,
		mapTypeId: location.type,
		availableServices: [...new Set([...city.services, CITY_SERVICES.ENCHANTER])],
		shops: (city.shops ?? []).map(shopId => ({ shopId })),
		inns: city.inns.map(inn => ({
			innId: inn.id,
			meals: inn.meals.slice(0, 3).map(({ id, ...meal }) => ({ mealId: id, ...meal })),
			rooms: inn.rooms.map(({ id, ...room }) => ({ roomId: id, ...room }))
		})),
		minimumCityStayScore: 1000,
		doctorPrice: 1500,
		notaryDebt: { money: 100, debt: 200 },
		affectionSheet: {
			affectionId: "sick", endTime: Date.now() + 60_000, effects: ["healingMultiplier"],
			remedies: [{ remedy: "bed", source: "cityInn" }]
		},
		home: { owned: { level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } } },
		guildDomain: {
			isInCity: true, guildName: "Guild", guildLevel: 100, isChief: true, isElder: false,
			shopLevel: 1, shelterLevel: 1, pantryLevel: 1, trainingGroundLevel: 1, recruitmentOfficeLevel: 1, recruitment: { open: false, minScore: 0 },
			treasury: 1000, playerMoney: 100, shelterPets: [], shelterMaxCount: 1,
			food: { common: 1, carnivorous: 1, herbivorous: 1, ultimate: 1 },
			foodCaps: [10, 10, 10, 10], maxBuyableFood: [0, 0, 0, 0],
			canUpgradeBuildings: { shop: null, shelter: null, pantry: null, trainingGround: null },
			canDeposit: { small: false, big: false, huge: false }
		},
		enchanter: enchanter(),
		...city.services.includes(CITY_SERVICES.BLACKSMITH)
			? { blacksmith: { upgradeableItems: [], enchantmentTransfers: [], playerMoney: 100 } } : {},
		...city.services.includes(CITY_SERVICES.SCRAP_DEALER)
			? { scrapDealer: { recyclableItems: [] } } : {},
		...city.services.includes(CITY_SERVICES.ROYAL_BLACKSMITH)
			? { royalBlacksmith: { status: "all_maxed", playerLevel: 120, upgradeableItems: [], playerMoney: 100, playerGems: 10 } } : {}
	});
}

function navigationIds(interaction: FakeInteraction): string[] {
	const message = interaction.messages.at(-1);
	if (!message) {
		throw new Error("Expected a displayed city menu");
	}
	return componentsOf(message).flatMap(button => button.custom_id ? [button.custom_id] : []);
}

async function visitCityMenus(interaction: FakeInteraction, main: string[]): Promise<void> {
	const backButtons = [ReportCityMenuIds.BACK_TO_CITY, HomeMenuIds.LEAVE_HOME, RoyalBlacksmithMenuIds.BACK_TO_CITY, ScrapDealerMenuIds.BACK_TO_CITY];
	for (const id of main) {
		if (id.startsWith(ReportCityMenuIds.CITY_SHOP_PREFIX)
			|| id === ReportCityMenuIds.MAIN_MENU_EXIT_CITY || id === ReportCityMenuIds.MAIN_MENU_STAY_CITY) {
			continue;
		}
		await click(interaction, id);
		const submenu = navigationIds(interaction);
		const back = backButtons.find(button => submenu.includes(button));
		if (!back) {
			throw new Error(`No return to town from ${id}`);
		}
		await click(interaction, back);
		expect(navigationIds(interaction)).toEqual(main);
	}
}

describe("city main menu", () => {
	it.each(cities)("keeps all actions in $file with care, enchanter, housing and guild access", async ({ city }) => {
		const data = crowdedCity(city);
		const shortcuts = [
			ReportCityMenuIds.HEAL_MENU, HomeMenuIds.HOME_MENU, HomeMenuIds.MANAGE_HOME_MENU, ReportCityMenuIds.GUILD_DOMAIN_MENU,
			ReportCityMenuIds.MAIN_MENU_EXIT_CITY, ReportCityMenuIds.MAIN_MENU_STAY_CITY,
			...city.inns.map(inn => `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}${inn.id}`),
			...(city.shops ?? []).map(id => `${ReportCityMenuIds.CITY_SHOP_PREFIX}${id}`)
		];
		for (const lng of LANGUAGE.LANGUAGES) {
			const interaction = await openCity(data, lng);
			const ids = navigationIds(interaction);
			expect(ids, lng).toEqual(expect.arrayContaining(shortcuts));
			expect(new Set(ids).size, lng).toBe(shortcuts.length + data.availableServices.length);
			await visitCityMenus(interaction, ids);
		}
	});

	it("checks the standalone shop message, its confirmation and the return to the catalogue", async () => {
		const { interaction, context } = fakeCommand();
		const items = Object.values(APOTHECARY_REMEDY_SHOP_ITEMS).map(id => ({
			id, price: 1000, amounts: [1], buyCallback: vi.fn()
		}));
		const shop = new ReactionCollectorShop([{ id: "remedies", items }], 4000, {
			apothecary: { customerRank: APOTHECARY_CUSTOMER_RANKS.NEWCOMER, remainingRemedies: 2 }
		});
		await dispatch(context, collectorPacket(shop));
		const main = customIds(interaction);
		const buy = main.find(id => id?.startsWith(CITY_SHOP_CUSTOM_IDS.BUY_PREFIX));
		if (!buy) {
			throw new Error("Missing apothecary purchase button");
		}
		const collector = latestCollector(interaction);
		const purchase = fakeClick(interaction.user, buy);
		await clickOn(collector, purchase);
		expect(componentsOf(singleMessage(purchase)).map(button => button.custom_id)).toContain(CITY_SHOP_CUSTOM_IDS.CANCEL_PURCHASE);
		const cancel = fakeClick(interaction.user, CITY_SHOP_CUSTOM_IDS.CANCEL_PURCHASE);
		await clickOn(collector, cancel);
		expect(componentsOf(singleMessage(cancel)).map(button => button.custom_id)).toEqual(main);
	});

	it("drops only decorative separators when navigating to a menu with 13 action sections", async () => {
		const container = new ContainerBuilder();
		for (let index = 0; index < 13; index++) {
			if (index > 0) {
				container.addSeparatorComponents(new SeparatorBuilder());
			}
			container.addSectionComponents(new SectionBuilder()
				.addTextDisplayComponents(new TextDisplayBuilder().setContent(`Service ${index}`))
				.setButtonAccessory(new ButtonBuilder().setLabel(`Visit ${index}`).setCustomId(`visit-${index}`).setStyle(ButtonStyle.Primary)));
		}
		const { interaction } = fakeCommand();
		const command = DiscordCache.getInteraction(interaction.id);
		if (!command) {
			throw new Error("Missing cached city command");
		}
		const first = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent("City"));
		const menus = new CrowniclesNestedMenus({ containers: [first] }, new Map([["services", { containers: [container] }]]));
		await menus.send(command);
		await menus.changeMenu("services");
		expect(messageComponentCount(lastMessage(interaction).payload)).toBe(40);
		expect(customIds(interaction)).toEqual(Array.from({ length: 13 }, (_, index) => `visit-${index}`));
		await menus.stopCurrentCollector();
		expect(componentsOf(lastMessage(interaction)).filter(button => button.disabled)).toHaveLength(13);
	});

	it("keeps the crowded port menu within Discord's budget and names each shop, including on return", async () => {
		const interaction = await openCity({
			mapLocationId: 26,
			mapTypeId: MapLocationConstants.TYPES.CITY,
			doctorPrice: 1500,
			home: {
				owned: { level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } },
				manage: { currentMoney: 100, requiredPlayerLevelForUpgrade: 15 }
			},
			availableServices: [CITY_SERVICES.BLACKSMITH, CITY_SERVICES.ENCHANTER],
			blacksmith: { upgradeableItems: [], enchantmentTransfers: [], playerMoney: 100 },
			enchanter: enchanter(),
			shops: ["generalShop", "tanner", "veterinarian"].map(shopId => ({ shopId, isEmpty: shopId === "tanner" })),
			inns: [{ innId: "fireside", meals: [], rooms: [] }],
			guildFoodShop: {
				guildName: "Guild", food: { common: 1, carnivorous: 1, herbivorous: 1, ultimate: 1 },
				foodCaps: [10, 10, 10, 10], maxBuyableFood: [0, 0, 0, 0], playerMoney: 100, treasury: 0
			}
		});
		const checkMenu = (): void => {
			const text = renderedText(lastMessage(interaction));
			expect(text).toContain("Mergagnan");
			expect(text).toContain("**80** / 120");
			expect(text).toContain("**40** / 100");
			expect(text).toContain("Obtenir un bilan de votre familier.");
			expect(componentsOf(lastMessage(interaction)).find(button => button.custom_id === ReportCityMenuIds.HEAL_MENU))
				.toMatchObject({ style: ButtonStyle.Secondary, disabled: false });
			const shops = componentsOf(lastMessage(interaction)).filter(button => button.custom_id?.startsWith(ReportCityMenuIds.CITY_SHOP_PREFIX));
			expect(shops).toMatchObject([
				{ label: "Boutique générale", disabled: false },
				{ label: "Le Tanneur", disabled: true },
				{ label: "Le Vétérinaire", disabled: false }
			]);
			expect(customIds(interaction)).toEqual([
				ReportCityMenuIds.HEAL_MENU, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}fireside`,
				HomeMenuIds.HOME_MENU, HomeMenuIds.MANAGE_HOME_MENU, ReportCityMenuIds.GUILD_FOOD_SHOP_MENU,
				ReportCityMenuIds.BLACKSMITH_MENU, ReportCityMenuIds.ENCHANTER_MENU,
				...["generalShop", "tanner", "veterinarian"].map(id => `${ReportCityMenuIds.CITY_SHOP_PREFIX}${id}`),
				ReportCityMenuIds.MAIN_MENU_EXIT_CITY, ReportCityMenuIds.MAIN_MENU_STAY_CITY
			]);
		};
		checkMenu();
		await click(interaction, ReportCityMenuIds.HEAL_MENU);
		expect(componentsOf(lastMessage(interaction)).filter(button => button.custom_id === ReportCityMenuIds.BACK_TO_CITY
			|| button.custom_id === ReportCityMenuIds.STAY_IN_CITY)).toMatchObject([
			{ label: "Retour aux services", style: ButtonStyle.Primary },
			{ label: "Fermer le menu", style: ButtonStyle.Secondary }
		]);
		await click(interaction, ReportCityMenuIds.BACK_TO_CITY);
		expect(sentPackets(ReactionCollectorReactPacket)).toHaveLength(0);
		checkMenu();
	});

	it("keeps the home introduction but presents each feature only next to its button", async () => {
		const data = cityData({
			home: { owned: { level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } } }
		});
		const interaction = await openCity(data);
		await click(interaction, HomeMenuIds.HOME_MENU);
		const text = renderedText(lastMessage(interaction));
		expect(text).toContain("Vous entrez dans votre maison");
		expect(text.match(/gratuitement/g)).toHaveLength(1);
		expect(text.match(/équipement de rechange/g)).toHaveLength(1);
		expect(text).toContain("Améliorez vos armes et armures");
		await click(interaction, ReportCityMenuIds.STAY_IN_CITY);
		expect(sentReactionTypes(new ReactionCollectorCity(data))).toEqual(["ReactionCollectorRefuseReaction"]);
	});

	it.each([false, true])("can cure an indebted player at full health in their free bed (apartment: %s)", async isApartment => {
		const data = cityData({
			home: { owned: { isApartment, level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } } },
			health: { current: 220, max: 220 },
			homeBedHealthGain: 0,
			notaryDebt: { money: 100, debt: 200 },
			doctorPrice: 700,
			affectionSheet: {
				affectionId: "sick", effects: ["healingMultiplier"], endTime: Date.now() + 60_000,
				remedies: [{ remedy: "bed", source: "homeBed" }]
			}
		});
		const interaction = await openCity(data);
		const innId = `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`;
		expect(componentsOf(lastMessage(interaction)).find(button => button.custom_id === innId)?.disabled).toBe(true);
		await click(interaction, ReportCityMenuIds.HEAL_MENU);
		expect(customIds(interaction)).not.toContain(innId);
		expect(renderedText(lastMessage(interaction))).toContain("gratuit dans votre logement");
		await click(interaction, HomeMenuIds.HOME_MENU);
		expect(sentPackets(ReactionCollectorReactPacket)).toHaveLength(0);
		expect(componentsOf(lastMessage(interaction)).find(item => item.custom_id === HomeMenuIds.FEATURE_BED)?.disabled).toBe(false);
		await click(interaction, HomeMenuIds.FEATURE_BED);
		expect(sentReactionTypes(new ReactionCollectorCity(data))).toEqual(["ReactionCollectorHomeBedReaction"]);
	});

	it("shows the same bed cooldown at home and at the inn", async () => {
		const interaction = await openCity({
			home: { owned: { level: 1, features: HomeLevel.LEVEL_1.features, cooking: { level: 0 } } },
			nextBedAvailableAt: asMilliseconds(Date.now() + 60_000)
		});
		await click(interaction, HomeMenuIds.HOME_MENU);
		expect(componentsOf(lastMessage(interaction)).find(button => button.label === "Se reposer")?.disabled).toBe(true);
		await click(interaction, HomeMenuIds.LEAVE_HOME);
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		expect(componentsOf(lastMessage(interaction)).find(button => button.label === "Louer")?.disabled).toBe(true);
		expect(componentsOf(lastMessage(interaction)).find(button => button.label === "Commander")?.disabled).toBe(false);
	});

	it("releases the exact city collector without leaving town when Discord could not display it", async () => {
		const { interaction, context } = fakeCommand("Citizen");
		Object.assign(interaction, { editReply: vi.fn().mockResolvedValue(null) });
		const packet = collectorPacket(new ReactionCollectorCity(cityData()));

		await dispatch(context, packet);

		const reactions = sentPackets(ReactionCollectorReactPacket);
		expect(reactions).toHaveLength(1);
		expect(reactions[0].packet.id).toBe(packet.id);
		expect(packet.reactions[reactions[0].packet.reactionIndex].type).toBe("ReactionCollectorRefuseReaction");
		expect(interaction.collectors).toHaveLength(0);
	});

	it("takes a debtor straight to the notary without duplicating the home management button", async () => {
		const interaction = await openCity({
			home: { manage: { newPrice: 500, currentMoney: 200 } },
			notaryDebt: { money: 200, debt: 400 }
		});
		expect(customIds(interaction).filter(id => id === HomeMenuIds.MANAGE_HOME_MENU)).toHaveLength(1);
		expect(renderedText(lastMessage(interaction))).toContain("400");
		expect(renderedText(lastMessage(interaction))).toContain("Voir le notaire");
		await click(interaction, HomeMenuIds.MANAGE_HOME_MENU);
		expect(customIds(interaction)).toContain(ReportCityMenuIds.NOTARY_REPAY_DEBT);
		expect(sentPackets(ReactionCollectorReactPacket)).toHaveLength(0);
	});

	it("offers the inns of the city, then leaving or staying", async () => {
		const interaction = await openCity();

		singleMessage(interaction);
		expect(customIds(interaction)).toEqual([
			`${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`,
			ReportCityMenuIds.MAIN_MENU_EXIT_CITY,
			ReportCityMenuIds.MAIN_MENU_STAY_CITY
		]);
	});

	it.each([
		[ReportCityMenuIds.MAIN_MENU_EXIT_CITY, "ReactionCollectorExitCityReaction"],
		[ReportCityMenuIds.MAIN_MENU_STAY_CITY, "ReactionCollectorRefuseReaction"]
	])("sends the reaction of %s", async (customId, reactionType) => {
		const interaction = await openCity();

		await click(interaction, customId);

		expect(sentReactionTypes(new ReactionCollectorCity(cityData()))).toEqual([reactionType]);
	});
});

describe("inn", () => {
	it("previews the remaining condition before paying for a meal or a room", async () => {
		const interaction = await openCity({
			affectionSheet: {
				affectionId: "feverish",
				endTime: Date.now() + 60_000,
				effects: ["healingMultiplier"],
				remedies: [
					{ remedy: "meal", source: "cityInn" },
					{ remedy: "bed", source: "cityInn" }
				]
			}
		});
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		const text = renderedText(lastMessage(interaction));
		expect(text).toMatch(/Tous les repas.*soin partiel.*Malade/u);
		expect(text).toMatch(/Toutes les chambres.*affection entièrement soignée/u);
	});

	it("shows actual gains next to each price without overselling a more expensive room", async () => {
		const interaction = await openCity({
			health: { current: 210, max: 220 },
			inns: cities.flatMap(({ city }) => crowdedCity(city).inns ?? []).filter(inn => inn.innId === "lordInn"),
			affectionSheet: {
				affectionId: "sick", effects: ["healingMultiplier"], endTime: Date.now() + 60_000,
				remedies: [{ remedy: "bed", source: "cityInn" }]
			}
		});

		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);

		const text = renderedText(lastMessage(interaction));
		expect(text.match(/Énergie \+ 60 /g)).toHaveLength(3);
		expect(text.match(/Vie \+ 10 /g)).toHaveLength(3);
		expect(text).toContain("Prix : 500");
		expect(text).toContain("Prix : 1500");
		expect(text.indexOf("Commander")).toBeLessThan(text.indexOf("affection entièrement soignée"));
		expect(text.indexOf("affection entièrement soignée")).toBeLessThan(text.indexOf("Chambre Simple"));
	});

	it("keeps rooms available while meals are on cooldown", async () => {
		const interaction = await openCity({ nextMealAvailableAt: asMilliseconds(Date.now() + 60_000) });
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		const message = lastMessage(interaction);
		expect(renderedText(message)).toContain("Disponible <t:");
		expect(componentsOf(message).filter(button => button.label === "Commander")).toMatchObject([{ disabled: true }, { disabled: true }]);
		expect(componentsOf(message).find(button => button.label === "Louer")?.disabled).toBe(false);
	});

	it("allows catching up on sleep without promising normal room healing", async () => {
		const interaction = await openCity({ catchUpSleepMinutes: 90 });
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		const message = lastMessage(interaction);
		expect(renderedText(message)).toContain("sans soin immédiat");
		expect(renderedText(message)).not.toContain("Vie +");
		expect(componentsOf(message).find(button => button.label === "Louer")?.disabled).toBe(false);
	});

	it.each([
		[`${ReportCityMenuIds.MEAL_PREFIX}stew`, "stew"],
		[`${ReportCityMenuIds.ROOM_PREFIX}simpleRoom`, "simpleRoom"]
	])("orders %s at the inn", async (customId, orderedId) => {
		const interaction = await openCity();
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);

		await click(interaction, customId);

		const packet = collectorPacket(new ReactionCollectorCity(cityData()));
		const [reaction] = sentPackets(ReactionCollectorReactPacket);
		expect(JSON.stringify(packet.reactions[reaction.packet.reactionIndex].data)).toContain(orderedId);
	});

	it("goes back to the city and stays in it", async () => {
		const interaction = await openCity();
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);

		await click(interaction, ReportCityMenuIds.BACK_TO_CITY);
		expect(customIds(interaction)).toContain(ReportCityMenuIds.MAIN_MENU_EXIT_CITY);
		await click(interaction, `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}lordInn`);
		await click(interaction, ReportCityMenuIds.STAY_IN_CITY);

		expect(sentReactionTypes(new ReactionCollectorCity(cityData()))).toEqual(["ReactionCollectorRefuseReaction"]);
	});
});

describe("enchanter", () => {
	const withEnchanter = {
		availableServices: [CITY_SERVICES.ENCHANTER],
		enchanter: enchanter()
	};

	it("still offers free disenchantment while spending is frozen", async () => {
		const interaction = await openCity({ ...withEnchanter, notaryDebt: { debt: 200, money: 100 } });
		await click(interaction, ReportCityMenuIds.ENCHANTER_MENU);
		expect(customIds(interaction)).not.toContain(`${ReportCityMenuIds.ENCHANT_ITEM_PREFIX}0`);
		expect(customIds(interaction)).toContain(ReportCityMenuIds.ENCHANTER_DISENCHANT_MENU);
	});

	it("offers today's enchantment for the enchantable items and the removal of an enchantment", async () => {
		const interaction = await openCity(withEnchanter);

		await click(interaction, ReportCityMenuIds.ENCHANTER_MENU);

		const text = renderedText(lastMessage(interaction));
		expect(text).toContain("Attaque PvP I");
		expect(customIds(interaction)).toEqual(expect.arrayContaining([
			`${ReportCityMenuIds.ENCHANT_ITEM_PREFIX}0`,
			ReportCityMenuIds.ENCHANTER_DISENCHANT_MENU,
			ReportCityMenuIds.BACK_TO_CITY
		]));
	});

	it("confirms the enchantment with its price and the balance of the player before telling Core", async () => {
		const interaction = await openCity(withEnchanter);
		await click(interaction, ReportCityMenuIds.ENCHANTER_MENU);

		await click(interaction, `${ReportCityMenuIds.ENCHANT_ITEM_PREFIX}0`);

		const confirmation = renderedText(lastMessage(interaction));
		expect(confirmation).toMatch(/1[\s\u202f]?000/);
		expect(confirmation).toMatch(/4[\s\u202f]?000/);
		expect(sentPackets(ReactionCollectorReactPacket)).toEqual([]);

		await click(interaction, ReportCityMenuIds.CITY_CONFIRMATION_CONFIRM);

		expect(sentReactionTypes(new ReactionCollectorCity(cityData(withEnchanter)))).toEqual(["ReactionCollectorEnchantReaction"]);
	});

	it("removes the enchantment of the chosen item after confirmation", async () => {
		const interaction = await openCity(withEnchanter);
		await click(interaction, ReportCityMenuIds.ENCHANTER_MENU);
		await click(interaction, ReportCityMenuIds.ENCHANTER_DISENCHANT_MENU);

		expect(renderedText(lastMessage(interaction))).toContain("Attaque PvE I");
		await click(interaction, `${ReportCityMenuIds.ENCHANTER_DISENCHANT_ITEM_PREFIX}0`);
		await click(interaction, ReportCityMenuIds.CITY_CONFIRMATION_CONFIRM);

		expect(sentReactionTypes(new ReactionCollectorCity(cityData(withEnchanter)))).toEqual(["ReactionCollectorEnchanterDisenchantReaction"]);
	});

	it("explains that the inventory has nothing to enchant", async () => {
		const interaction = await openCity({
			availableServices: [CITY_SERVICES.ENCHANTER],
			enchanter: {
				...enchanter(),
				enchantableItems: [],
				disenchantableItems: [],
				isInventoryEmpty: true
			}
		});

		await click(interaction, ReportCityMenuIds.ENCHANTER_MENU);

		expect(customIds(interaction)).not.toContain(`${ReportCityMenuIds.ENCHANT_ITEM_PREFIX}0`);
		expect(customIds(interaction)).not.toContain(ReportCityMenuIds.ENCHANTER_DISENCHANT_MENU);
	});
});

describe("scrap dealer", () => {
	const withScrapDealer = {
		availableServices: [CITY_SERVICES.SCRAP_DEALER],
		scrapDealer: {
			recyclableItems: [
				{
					slot: 1,
					category: ItemCategory.WEAPON,
					itemId: WEAPON.details.id,
					details: WEAPON.details,
					recoveredMaterials: [
						{
							materialId: 1, quantity: 3
						}
					],
					recoveredMoney: 50,
					moneyBlessingBonus: 5
				}
			]
		}
	};

	it("previews what recycling an item gives back before telling Core", async () => {
		const interaction = await openCity(withScrapDealer);
		await click(interaction, ReportCityMenuIds.SCRAP_DEALER_MENU);
		expect(customIds(interaction)).toContain(`${ScrapDealerMenuIds.SELECT_ITEM_PREFIX}0`);

		await click(interaction, `${ScrapDealerMenuIds.SELECT_ITEM_PREFIX}0`);

		const preview = renderedText(lastMessage(interaction));
		expect(preview).toContain("Chlorate de potassium");
		expect(preview).toContain("45");
		expect(preview).toContain("**Bourse dorée** : vous gagnez **5 ");
		expect(sentPackets(ReactionCollectorReactPacket)).toEqual([]);

		await click(interaction, ScrapDealerMenuIds.CONFIRM_RECYCLE);

		expect(sentReactionTypes(new ReactionCollectorCity(cityData(withScrapDealer)))).toEqual(["ReactionCollectorScrapDealerRecycleReaction"]);
	});

	it("goes back from the preview to the list, then to the city", async () => {
		const interaction = await openCity(withScrapDealer);
		await click(interaction, ReportCityMenuIds.SCRAP_DEALER_MENU);
		await click(interaction, `${ScrapDealerMenuIds.SELECT_ITEM_PREFIX}0`);

		await click(interaction, ScrapDealerMenuIds.BACK_TO_LIST);
		expect(customIds(interaction)).toContain(`${ScrapDealerMenuIds.SELECT_ITEM_PREFIX}0`);
		await click(interaction, ScrapDealerMenuIds.BACK_TO_CITY);

		expect(customIds(interaction)).toContain(ReportCityMenuIds.MAIN_MENU_EXIT_CITY);
		expect(sentPackets(ReactionCollectorReactPacket)).toEqual([]);
	});

	it("tells that nothing can be recycled", async () => {
		const interaction = await openCity({
			availableServices: [CITY_SERVICES.SCRAP_DEALER],
			scrapDealer: { recyclableItems: [] }
		});

		await click(interaction, ReportCityMenuIds.SCRAP_DEALER_MENU);

		expect(customIds(interaction)).not.toContain(`${ScrapDealerMenuIds.SELECT_ITEM_PREFIX}0`);
	});
});

describe("setting of the crystals of the veil talisman", () => {
	function royalCastle(veilSetting?: { price: number; canAfford: boolean }): CityOverrides {
		return {
			availableServices: [CITY_SERVICES.ROYAL_BLACKSMITH],
			royalBlacksmith: {
				status: "not_worthy", playerLevel: 60, upgradeableItems: [], playerMoney: 40_000, playerGems: 0,
				...veilSetting ? { veilSetting } : {}
			}
		};
	}

	it("is offered to a player too weak for the upgrades and asked to Core", async () => {
		const overrides = royalCastle({
			price: 30_000, canAfford: true
		});
		const interaction = await openCity(overrides);
		await click(interaction, ReportCityMenuIds.ROYAL_BLACKSMITH_MENU);
		const text = renderedText(lastMessage(interaction));
		expect(text).toContain("Faire sertir les cristaux de Brann");
		expect(text).toContain("Puis il aperçoit les cristaux de Brann");
		expect(text).not.toContain("Son art n'est réservé");
		await click(interaction, RoyalBlacksmithMenuIds.VEIL_SETTING);
		expect(sentReactionTypes(new ReactionCollectorCity(cityData(overrides)))).toEqual([ReactionCollectorRoyalBlacksmithVeilSettingReaction.name]);
	});

	it("is disabled without enough money, and hidden out of this step of the quest", async () => {
		const poor = await openCity(royalCastle({
			price: 30_000, canAfford: false
		}));
		await click(poor, ReportCityMenuIds.ROYAL_BLACKSMITH_MENU);
		expect(componentsOf(lastMessage(poor)).find(button => button.custom_id === RoyalBlacksmithMenuIds.VEIL_SETTING)?.disabled).toBe(true);

		const other = await openCity(royalCastle());
		await click(other, ReportCityMenuIds.ROYAL_BLACKSMITH_MENU);
		expect(customIds(other)).not.toContain(RoyalBlacksmithMenuIds.VEIL_SETTING);
	});
});
