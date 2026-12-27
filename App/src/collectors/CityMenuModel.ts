import {
	CITY_REACTION_KINDS,
	GENERIC_REACTION_KINDS,
	CityMobileSnapshot,
	ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	ALTERATION_REMEDIES, AlterationRemedy
} from "ws-packets/src/objects/Affection";
import type {
	CityEntry,
	CityGroup,
	CityGroupingOptions,
	CityGroupingState,
	CityListItem,
	CityMenuModel,
	CityNavigationItem,
	CitySubmenu
} from "@/src/collectors/CityCollector";
import { compactCityDescription } from "@/src/collectors/CityRowDetails";
import { homeIconPath } from "@/src/collectors/CityHomeItems";
import { formatMoney } from "@/src/display/Amounts";
import {
	bedCuresAffection, missingHealth
} from "@/src/collectors/CityCare";
import { affectionName } from "@/src/display/Affections";
import { i18n } from "@/src/translations/i18n";

export type {
	CityGroupingOptions, CityNavigationItem
};

const CITY_REACTION_ORDER: Partial<Record<ReactionCollectorReaction["type"], number>> = {
	[CITY_REACTION_KINDS.HOME_MENU]: 0,
	[CITY_REACTION_KINDS.BUY_HOME]: 1,
	[CITY_REACTION_KINDS.UPGRADE_HOME]: 2,
	[CITY_REACTION_KINDS.MOVE_HOME]: 3,
	[CITY_REACTION_KINDS.APARTMENT_BUY]: 4,
	[CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT]: 5,
	[CITY_REACTION_KINDS.HOME_BED]: 6,
	[CITY_REACTION_KINDS.UPGRADE_ITEM]: 7,
	[CITY_REACTION_KINDS.INN_MEAL]: 0,
	[CITY_REACTION_KINDS.INN_ROOM]: 1,
	[CITY_REACTION_KINDS.ENCHANT]: 0,
	[CITY_REACTION_KINDS.ENCHANTER_DISENCHANT]: 1,
	[CITY_REACTION_KINDS.BLACKSMITH_UPGRADE]: 0,
	[CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER]: 1,
	[CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE]: 0,
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE]: 0,
	[CITY_REACTION_KINDS.GARDEN_HARVEST]: 0,
	[CITY_REACTION_KINDS.GARDEN_WATER]: 1,
	[CITY_REACTION_KINDS.GARDEN_COMPOST]: 2,
	[CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]: 0,
	[CITY_REACTION_KINDS.SHOP]: 0
};

const CITY_SUBMENU_ORDER: Record<CitySubmenu, number> = {
	home: 0,
	homeBed: 1,
	homeChest: 2,
	homeGarden: 3,
	homeCooking: 4,
	homeUpgrade: 5,
	notary: 6,
	inn: 0,
	enchanter: 7,
	blacksmith: 8,
	scrapDealer: 9,
	royalBlacksmith: 10,
	guild: 0,
	guildFoodShop: 1,
	care: -1,
	bossArchivist: 11
};

type CityNavigationDefinition = {
	iconPath: string; titleKey: string; subtitleKey: string;
};

const CITY_NAVIGATION_META: Record<Exclude<CitySubmenu, "inn">, CityNavigationDefinition> = {
	home: {
		iconPath: "city.home.5", titleKey: "app:city.labels.home", subtitleKey: "app:city.subtitles.homeScreen"
	},
	homeBed: {
		iconPath: "city.homeUpgrades.bed", titleKey: "app:city.labels.bed", subtitleKey: "app:city.subtitles.bed"
	},
	homeChest: {
		iconPath: "city.homeUpgrades.chest", titleKey: "app:city.labels.chest", subtitleKey: "app:city.subtitles.chest"
	},
	homeGarden: {
		iconPath: "city.homeUpgrades.garden", titleKey: "app:city.labels.garden", subtitleKey: "app:city.subtitles.garden"
	},
	homeCooking: {
		iconPath: "city.homeUpgrades.cooking", titleKey: "app:city.labels.cooking", subtitleKey: "app:city.subtitles.cookingScreen"
	},
	homeUpgrade: {
		iconPath: "city.homeUpgrades.upgradeEquipment", titleKey: "app:city.labels.upgradeStation", subtitleKey: "app:city.subtitles.upgradeStation"
	},
	notary: {
		iconPath: "city.manageHome", titleKey: "app:city.actions.notary", subtitleKey: "app:city.subtitles.notary"
	},
	enchanter: {
		iconPath: "city.services.enchanter", titleKey: "app:city.labels.enchanter", subtitleKey: "commands:report.city.reactions.enchanter.description"
	},
	blacksmith: {
		iconPath: "city.services.blacksmith", titleKey: "app:city.labels.blacksmith", subtitleKey: "commands:report.city.blacksmith.menuDescription"
	},
	scrapDealer: {
		iconPath: "city.services.scrapDealer", titleKey: "app:city.labels.scrapDealer", subtitleKey: "commands:report.city.scrapDealer.menuDescription"
	},
	royalBlacksmith: {
		iconPath: "city.services.royalBlacksmith", titleKey: "app:city.labels.royalBlacksmith", subtitleKey: "commands:report.city.royalBlacksmith.menuDescription"
	},
	guild: {
		iconPath: "city.guildDomain.menu", titleKey: "app:city.labels.guildDomain", subtitleKey: "app:city.notes.guildDomain"
	},
	guildFoodShop: {
		iconPath: "expedition.food", titleKey: "commands:report.city.guildFoodShop.label", subtitleKey: "app:city.notes.guildFoodShop"
	},
	care: {
		iconPath: "affectionSheet.heal", titleKey: "commands:report.city.heal.label", subtitleKey: "commands:report.city.heal.description"
	},
	bossArchivist: {
		iconPath: "city.services.bossArchivist", titleKey: "commands:report.city.bossArchivist.serviceTitle", subtitleKey: "commands:report.city.bossArchivist.serviceDescription"
	}
};

type CityNavigationConfig = {
	group: Exclude<CityGroup, "elsewhere">; view: Exclude<CitySubmenu, "inn">; key: string;
};

const CITY_NAVIGATION_REACTIONS: Partial<Record<ReactionCollectorReaction["type"], CityNavigationConfig>> = {
	[CITY_REACTION_KINDS.HOME_MENU]: {
		group: "housing", view: "home", key: "home"
	},
	[CITY_REACTION_KINDS.BLACKSMITH_MENU]: {
		group: "services", view: "blacksmith", key: "blacksmith"
	},
	[CITY_REACTION_KINDS.SCRAP_DEALER_MENU]: {
		group: "services", view: "scrapDealer", key: "scrap-dealer"
	},
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_MENU]: {
		group: "services", view: "royalBlacksmith", key: "royal-blacksmith"
	},
	[CITY_REACTION_KINDS.GUILD_DOMAIN_MENU]: {
		group: "guild", view: "guild", key: "guild-domain"
	}
};

const CITY_SUBMENU_REACTIONS: Partial<Record<ReactionCollectorReaction["type"], CitySubmenu>> = {
	[CITY_REACTION_KINDS.ENCHANT]: "enchanter",
	[CITY_REACTION_KINDS.ENCHANTER_DISENCHANT]: "enchanter",
	[CITY_REACTION_KINDS.BUY_HOME]: "notary",
	[CITY_REACTION_KINDS.UPGRADE_HOME]: "notary",
	[CITY_REACTION_KINDS.MOVE_HOME]: "notary",
	[CITY_REACTION_KINDS.APARTMENT_BUY]: "notary",
	[CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT]: "notary",
	[CITY_REACTION_KINDS.HOME_BED]: "homeBed",
	[CITY_REACTION_KINDS.UPGRADE_ITEM]: "homeUpgrade",
	[CITY_REACTION_KINDS.GARDEN_HARVEST]: "homeGarden",
	[CITY_REACTION_KINDS.GARDEN_WATER]: "homeGarden",
	[CITY_REACTION_KINDS.GARDEN_COMPOST]: "homeGarden",
	[CITY_REACTION_KINDS.BLACKSMITH_UPGRADE]: "blacksmith",
	[CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER]: "blacksmith",
	[CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE]: "scrapDealer",
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE]: "royalBlacksmith",
	[CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]: "notary",
	[CITY_REACTION_KINDS.NOTARY_REPAY_DEBT]: "notary",
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING]: "royalBlacksmith",
	[CITY_REACTION_KINDS.DOCTOR]: "care"
};

export function cityNavigationMeta(view: Exclude<CitySubmenu, "inn">): Omit<CityNavigationItem, "kind" | "key" | "view"> {
	const definition = CITY_NAVIGATION_META[view];
	return {
		iconPath: definition.iconPath, title: i18n.t(definition.titleKey), subtitle: i18n.t(definition.subtitleKey)
	};
}

function navigationItem(view: Exclude<CitySubmenu, "inn">, key: string): CityNavigationItem {
	return {
		kind: "navigation", key, view, ...cityNavigationMeta(view)
	};
}

type OwnedHome = NonNullable<CityMobileSnapshot["home"]>["owned"];

/** The roof the player has in this city: their house, or the apartment standing in for it. */
export function ownedHomeSign(homeOwned: OwnedHome): Pick<CityNavigationItem, "iconPath" | "title"> {
	return homeOwned?.isApartment
		? {
			iconPath: "city.apartmentNotary.menu", title: i18n.t("app:city.labels.apartment")
		}
		: {
			iconPath: homeIconPath(homeOwned?.level), title: i18n.t("app:city.labels.home")
		};
}

function homeNavigationItem(homeOwned: OwnedHome): CityNavigationItem {
	const apartment = homeOwned?.isApartment === true;
	return {
		kind: "navigation", key: "home", view: "home", ...ownedHomeSign(homeOwned), subtitle: i18n.t(apartment ? "commands:report.city.homes.goToOwnedApartmentDescription" : "commands:report.city.homes.goToOwnedHomeDescription", { level: homeOwned?.level })
	};
}

function innNavigationItem(innId: string): CityNavigationItem {
	return {
		kind: "navigation", key: `inn-${innId}`, view: "inn", innId, iconPath: "city.inn", title: i18n.t("app:city.labels.inn", { name: i18n.t(`commands:report.city.inns.names.${innId}`) }), subtitle: i18n.t("commands:report.city.reactions.inn.description")
	};
}

function sortCityItems(left: CityListItem, right: CityListItem): number {
	const order = (item: CityListItem): number => item.kind === "navigation" ? CITY_SUBMENU_ORDER[item.view] : item.kind === "info" ? Number.MAX_SAFE_INTEGER : CITY_REACTION_ORDER[item.entry.reaction.type] ?? Number.MAX_SAFE_INTEGER;
	return order(left) - order(right);
}

function emptyCityGroups(): Record<CityGroup, CityListItem[]> {
	return {
		housing: [], services: [], shops: [], guild: []
	};
}

function emptyCitySubmenus(): Record<CitySubmenu, CityEntry[]> {
	return {
		home: [],
		homeBed: [],
		homeChest: [],
		homeGarden: [],
		homeCooking: [],
		homeUpgrade: [],
		notary: [],
		inn: [],
		enchanter: [],
		blacksmith: [],
		scrapDealer: [],
		royalBlacksmith: [],
		guild: [],
		guildFoodShop: [],
		care: [],
		bossArchivist: []
	};
}

function addNavigationEntry(state: CityGroupingState, entry: CityEntry, options: CityGroupingOptions): boolean {
	const navigation = CITY_NAVIGATION_REACTIONS[entry.reaction.type];
	if (!navigation) {
		return false;
	}
	state.groups[navigation.group].push(navigation.view === "home" ? homeNavigationItem(options.homeOwned) : navigationItem(navigation.view, navigation.key));
	return true;
}

function addShopEntry(state: CityGroupingState, entry: CityEntry): boolean {
	if (entry.reaction.type === CITY_REACTION_KINDS.SHOP) {
		state.groups.shops.push({
			kind: "reaction", entry
		});
		return true;
	}
	return false;
}

function addInnEntry(state: CityGroupingState, entry: CityEntry): boolean {
	if (entry.reaction.type !== CITY_REACTION_KINDS.INN_MEAL && entry.reaction.type !== CITY_REACTION_KINDS.INN_ROOM) {
		return false;
	}
	const innId = (entry.reaction.data as { innId: string }).innId;
	state.inns.set(innId, [...state.inns.get(innId) ?? [], entry]);
	return true;
}

function addSubmenuEntry(state: CityGroupingState, entry: CityEntry): boolean {
	const submenu = CITY_SUBMENU_REACTIONS[entry.reaction.type];
	if (!submenu) {
		return false;
	}
	state.submenus[submenu].push(entry);
	state.hasNotary ||= submenu === "notary";
	state.hasGuildActions ||= submenu === "guild";
	return true;
}

type CityEntryHandler = (state: CityGroupingState, entry: CityEntry, options: CityGroupingOptions) => boolean;

const CITY_ENTRY_HANDLERS: CityEntryHandler[] = [
	addNavigationEntry,
	(state, entry): boolean => addShopEntry(state, entry),
	(state, entry): boolean => addInnEntry(state, entry),
	(state, entry): boolean => addSubmenuEntry(state, entry)
];

/** Never a row: refusing the city, closing a chest the app manages through its own requests, and the way out, which has its own button. */
const HIDDEN_CITY_REACTIONS = new Set<ReactionCollectorReaction["type"]>([
	GENERIC_REACTION_KINDS.REFUSE,
	CITY_REACTION_KINDS.HOME_CHEST_CLOSE,
	CITY_REACTION_KINDS.EXIT
]);

function addCityEntry(state: CityGroupingState, entry: CityEntry, options: CityGroupingOptions): void {
	if (HIDDEN_CITY_REACTIONS.has(entry.reaction.type)) {
		return;
	}
	for (const handler of CITY_ENTRY_HANDLERS) {
		if (handler(state, entry, options)) {
			return;
		}
	}
	state.groups.services.push({
		kind: "reaction", entry
	});
}

function addAvailableInn(state: CityGroupingState, innId: string, existingInnIds: Set<string>): void {
	if (existingInnIds.has(innId)) {
		return;
	}
	state.groups.services.push(innNavigationItem(innId));
	existingInnIds.add(innId);
}

function addInnServices(state: CityGroupingState, innIds: string[] | undefined): void {
	for (const [innId, innEntries] of state.inns) {
		state.submenus.inn.push(...innEntries);
		state.groups.services.push(innNavigationItem(innId));
	}
	const existingInnIds = new Set(state.inns.keys());
	for (const innId of innIds ?? []) {
		addAvailableInn(state, innId, existingInnIds);
	}
}

/** What ails the player is said on the row that treats it, first among the services. */
function addCareService(state: CityGroupingState, care: CityGroupingOptions["care"]): void {
	if (!care) {
		return;
	}
	const { affectionSheet } = care;
	state.groups.services.push({
		...navigationItem("care", "care"),
		...affectionSheet
			? {
				iconPath: `effects.${affectionSheet.affectionId}`, subtitle: affectionName(affectionSheet.affectionId)
			}
			: { subtitle: i18n.t("app:city.care.missingHealth", { count: missingHealth(care) }) }
	});
}

/**
 * A rent waiting at the notary is said on his row, so collecting it is how the player learns apartments pay;
 * a debt comes before everything else, since it freezes the money of the player.
 */
function addNotaryService(state: CityGroupingState, {
	rentToClaim, notaryDebt
}: CityGroupingOptions): void {
	if (!state.hasNotary && !notaryDebt) {
		return;
	}
	const notary = navigationItem("notary", "notary");
	if (notaryDebt) {
		state.groups.housing.push({
			...notary, iconPath: "city.apartmentNotary.repayDebt", subtitle: i18n.t("app:city.debt.owed", { debt: formatMoney(notaryDebt.debt) })
		});
		return;
	}
	state.groups.housing.push(rentToClaim
		? {
			...notary, subtitle: i18n.t("app:city.subtitles.notaryRent", { amount: formatMoney(rentToClaim) })
		}
		: notary);
}

function addGuildService(state: CityGroupingState): void {
	if (!state.hasGuildActions) {
		return;
	}
	const hasGuildNavigation = state.groups.guild.some(item => item.kind === "navigation" && item.view === "guild");
	if (hasGuildNavigation) {
		return;
	}
	state.groups.guild.push(navigationItem("guild", "guild-domain"));
}

function addEnchanterService(state: CityGroupingState, availableServices: string[] | undefined): void {
	if (state.submenus.enchanter.length > 0 || availableServices?.includes("enchanter")) {
		state.groups.services.push(navigationItem("enchanter", "enchanter"));
	}
}

function addBossArchivistService(state: CityGroupingState, availableServices: string[] | undefined): void {
	if (availableServices?.includes("bossArchivist")) {
		state.groups.services.push(navigationItem("bossArchivist", "boss-archivist"));
	}
}

function addAvailableServices(state: CityGroupingState, options: CityGroupingOptions): void {
	addCareService(state, options.care);
	addNotaryService(state, options);
	addGuildService(state);
	addEnchanterService(state, options.availableServices);
	addBossArchivistService(state, options.availableServices);
}

function addEmptyShops(state: CityGroupingState, shops: CityGroupingOptions["shops"]): void {
	for (const shop of shops ?? []) {
		if (!shop.isEmpty) {
			continue;
		}
		state.groups.shops.push({
			kind: "info", key: `empty-shop-${shop.shopId}`, iconPath: `city.shops.${shop.shopId}`, title: i18n.t(`commands:report.city.shops.${shop.shopId}.label`), subtitle: compactCityDescription(i18n.t("commands:report.city.shopEmptyDescription"))
		});
	}
}

function addGuildFoodShop(state: CityGroupingState, foodShop: CityGroupingOptions["guildFoodShop"]): void {
	if (!foodShop) {
		return;
	}
	state.groups.guild.push({
		...navigationItem("guildFoodShop", "guild-food-shop"), subtitle: i18n.t("app:guildDomain.foodShopDescription", { guild: foodShop.guildName })
	});
}

function decorateHomeNavigation(state: CityGroupingState, home: CityGroupingOptions["homeOwned"]): void {
	if (!home) {
		return;
	}
	state.groups.housing = state.groups.housing.map(item => item.kind === "navigation" && item.view === "home"
		? {
			...item,
			subtitle: i18n.t(home.isApartment ? "app:city.subtitles.apartmentDetails" : "app:city.subtitles.homeDetails", {
				level: home.level,
				services: [
					home.hasBed ? i18n.t("app:city.summary.bed") : null,
					home.hasChest ? i18n.t("app:city.summary.chest") : null,
					home.hasGarden ? i18n.t("app:city.summary.garden") : null,
					home.hasCooking ? i18n.t("app:city.summary.cooking") : null,
					home.hasUpgradeStation ? i18n.t("app:city.summary.forge") : null
				].filter(Boolean).join(", ")
			})
		}
		: item);
}

/** The home the player cannot reach from here, and the apartment that would open it when the city sells one. */
function addHomeElsewhere(model: CityMenuModel, {
	homeElsewhere, apartmentForSale
}: CityGroupingOptions): void {
	if (!homeElsewhere) {
		return;
	}
	const values = { mapLocationId: homeElsewhere.mapLocationId };
	model.groups.housing.unshift({
		kind: "info",
		key: "home-elsewhere",
		iconPath: homeIconPath(homeElsewhere.level),
		title: i18n.t("app:city.labels.home"),
		subtitle: "",
		lock: { reason: i18n.t(apartmentForSale ? "app:city.locks.homeElsewhereApartment" : "app:city.locks.homeElsewhere", values) }
	});
}

function sortCityModel(state: CityGroupingState): CityMenuModel {
	for (const group of Object.values(state.groups)) {
		group.sort(sortCityItems);
	}
	for (const submenu of Object.values(state.submenus)) {
		submenu.sort((left, right) => (CITY_REACTION_ORDER[left.reaction.type] ?? Number.MAX_SAFE_INTEGER) - (CITY_REACTION_ORDER[right.reaction.type] ?? Number.MAX_SAFE_INTEGER));
	}
	return {
		groups: state.groups, submenus: state.submenus
	};
}

export function groupCityEntries(entries: CityEntry[], options: CityGroupingOptions = {}): CityMenuModel {
	const state: CityGroupingState = {
		groups: emptyCityGroups(), submenus: emptyCitySubmenus(), inns: new Map(), hasNotary: Boolean(options.homeManage), hasGuildActions: false
	};
	entries.forEach(entry => addCityEntry(state, entry, options));
	addAvailableServices(state, options);
	addInnServices(state, options.innIds);
	addEmptyShops(state, options.shops);
	addGuildFoodShop(state, options.guildFoodShop);
	decorateHomeNavigation(state, options.homeOwned);
	const model = sortCityModel(state);
	addHomeElsewhere(model, options);
	return model;
}

/** The bed of the player, when a night there would do them good. */
function careBeds(snapshot: CityMobileSnapshot | undefined): CityListItem[] {
	const bedHelps = missingHealth(snapshot) > 0 || bedCuresAffection(snapshot);
	if (!bedHelps || !snapshot?.home?.owned?.hasBed) {
		return [];
	}
	const restsUntil = snapshot.innCooldowns?.roomAvailableAt;
	return [
		{
			...navigationItem("homeBed", "care-bed"), ...restsUntil === undefined ? {} : { restsUntil }
		}
	];
}

/** The inns of the city, closed to a player whose money a debt freezes. */
function careInns(snapshot: CityMobileSnapshot | undefined): CityListItem[] {
	if (!snapshot?.inns || snapshot.notaryDebt) {
		return [];
	}
	return snapshot.inns.map(inn => innNavigationItem(inn.innId));
}

/** Where else the city treats the player: their own bed first, which is free, then the inns. */
export function careNavigation(snapshot: CityMobileSnapshot | undefined): CityListItem[] {
	return [...careBeds(snapshot), ...careInns(snapshot)];
}

/** The place of the city that gives a remedy: the bed of the player before the inn, which is paid for. */
export function remedyPlace(remedy: AlterationRemedy, snapshot: CityMobileSnapshot): CityNavigationItem | undefined {
	const places = careNavigation(snapshot).filter(item => item.kind === "navigation");
	switch (remedy) {
		case ALTERATION_REMEDIES.BED: return places[0];
		case ALTERATION_REMEDIES.MEAL: return places.find(place => place.view === "inn");
		default: return undefined;
	}
}

export function submenuTitle(view: CitySubmenu, innId?: string): {
	eyebrow: string; title: string; subtitle?: string;
} {
	if (view === "inn" && innId) {
		const name = i18n.t(`commands:report.city.inns.names.${innId}`);
		return {
			eyebrow: i18n.t("app:city.titles.eyebrow"), title: i18n.t("app:city.labels.inn", { name }), subtitle: compactCityDescription(i18n.t("commands:report.city.reactions.inn.description"))
		};
	}
	const meta = cityNavigationMeta(view as Exclude<CitySubmenu, "inn">);
	return {
		eyebrow: i18n.t("app:city.titles.eyebrow"), title: meta.title, subtitle: meta.subtitle
	};
}
