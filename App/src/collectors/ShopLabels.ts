import { i18n } from "@/src/translations/i18n";

/** The numeric ids are defined by Lib's ShopItemType enum and are stable on the wire. */
const SHOP_ITEM_KEYS = [
	"dailyPotion",
	"randomItem",
	"alterationHeal",
	"fullRegen",
	"slotExtension",
	"moneyMouthBadge",
	"commonFood",
	"herbivorousFood",
	"carnivorousFood",
	"ultimateFood",
	"money",
	"treasure",
	"kingsFavor",
	"skipMission",
	"lovePointsValue",
	"smallGuildXp",
	"energyHeal",
	"bigGuildXp",
	"questMasterBadge",
	"token",
	"plantSlotExtension",
	"weeklyPlantTier1",
	"weeklyPlantTier2",
	"weeklyPlantTier3",
	"marketAnalysis",
	"woodCommonBundle",
	"woodUncommonBundle",
	"randomMaterialPack",
	"remoteHarvestTalisman",
	"tokenCharity",
	"remedyHerbalTea",
	"remedyMoonInfusion",
	"remedyFieryBroth",
	"remedyStew",
	"remedyPoultice",
	"remedyCrystalOintment",
	"remedyHotSoup",
	"remedyHealingBalm"
] as const;

type ShopItemReference = { shopItemId: number };

export function shopItemKey({ shopItemId }: ShopItemReference): string {
	return SHOP_ITEM_KEYS[shopItemId] ?? `item-${shopItemId}`;
}

const REMEDY_ITEM = /^remedy(?<remedy>[A-Z].*)$/u;

/** The cooked remedy an article of the apothecary is, or null for anything else on sale. */
export function shopItemRemedy(reference: ShopItemReference): string | null {
	const remedy = REMEDY_ITEM.exec(shopItemKey(reference))?.groups?.remedy;
	return remedy ? remedy.charAt(0).toLowerCase() + remedy.slice(1) : null;
}

export function shopItemName(reference: ShopItemReference): string {
	const key = shopItemKey(reference);

	/*
	 * The daily potion label is built from the category in Discord. There is no
	 * `shopItems.dailyPotion.name` translation, so use the dedicated app label.
	 */
	return key === "dailyPotion"
		? i18n.t("app:city.shop.dailyPotion")
		: i18n.t(`commands:shop.shopItems.${key}.name`);
}
