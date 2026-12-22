/**
 * Constants for city menu IDs.
 * These are used as custom IDs for Discord buttons in the city report menus.
 */
import { ButtonStyle } from "discord.js";
import { CityNestedMenuIds } from "../../../../../Lib/src/constants/CityNestedMenuIds";

export const ReportCityMenuIds = {
	// --- Navigation ---
	/** Back to city main menu from any sub-menu */
	BACK_TO_CITY: "BACK_TO_CITY",

	/** Blacksmith sub-menu */
	BLACKSMITH_MENU: CityNestedMenuIds.BLACKSMITH,

	/** Scrap dealer sub-menu */
	SCRAP_DEALER_MENU: "SCRAP_DEALER_MENU",

	/** Royal Blacksmith sub-menu (special: only at the royal castle, lvl 100+ for level-5 upgrades). */
	ROYAL_BLACKSMITH_MENU: CityNestedMenuIds.ROYAL_BLACKSMITH,

	/** Enchanter sub-menu */
	ENCHANTER_MENU: CityNestedMenuIds.ENCHANTER,

	/** Castle archivist who tracks final island boss records. */
	BOSS_ARCHIVIST_MENU: "BOSS_ARCHIVIST_MENU",

	/** « Se soigner »: the sheet of the affection and where to find its remedies */
	HEAL_MENU: "HEAL_MENU",
	DOCTOR_CONFIRM: "DOCTOR_CONFIRM",

	BOSS_ARCHIVIST_PERSONAL_MENU: "BOSS_ARCHIVIST_PERSONAL_MENU",

	BOSS_ARCHIVIST_LEADERBOARD_MENU: "BOSS_ARCHIVIST_LEADERBOARD_MENU",

	BOSS_ARCHIVIST_PERSONAL_BOSS_PREFIX: "BOSS_ARCHIVIST_PERSONAL_BOSS_",

	BOSS_ARCHIVIST_LEADERBOARD_BOSS_PREFIX: "BOSS_ARCHIVIST_LEADERBOARD_BOSS_",

	BOSS_ARCHIVIST_CLASS_PREFIX: "BOSS_ARCHIVIST_CLASS_",

	// --- Main menu actions ---
	/** Exit city button */
	MAIN_MENU_EXIT_CITY: "MAIN_MENU_EXIT_CITY",

	/** Stay in city button (main menu variant) */
	MAIN_MENU_STAY_CITY: "MAIN_MENU_STAY_CITY",

	// --- Prefixes ---
	/** Prefix for city shop buttons (followed by shopId) */
	CITY_SHOP_PREFIX: "CITY_SHOP_",

	/** Prefix for inn buttons on main menu (followed by innId) */
	MAIN_MENU_INN_PREFIX: "MAIN_MENU_INN_",

	/** Prefix for inn sub-menu keys (followed by innId) */
	INN_PREFIX: "INN_",

	/** Prefix for meal buttons in inn menu (followed by mealId) */
	MEAL_PREFIX: "MEAL_",

	/** Prefix for room buttons in inn menu (followed by roomId) */
	ROOM_PREFIX: "ROOM_",

	/** Prefix for enchant item buttons (followed by index) */
	ENCHANT_ITEM_PREFIX: "ENCHANT_ITEM_",

	/** Enchanter free disenchant sub-menu */
	ENCHANTER_DISENCHANT_MENU: "ENCHANTER_DISENCHANT_MENU",

	/** Prefix for enchanter disenchant item buttons (followed by index) */
	ENCHANTER_DISENCHANT_ITEM_PREFIX: "ENCHANTER_DISENCHANT_ITEM_",

	/** Back to the enchanter from its disenchant sub-menu */
	BACK_TO_ENCHANTER: "BACK_TO_ENCHANTER",

	// --- Notary actions ---
	/** Buy a new home */
	BUY_HOME: "BUY_HOME",

	/** Upgrade existing home */
	UPGRADE_HOME: "UPGRADE_HOME",

	/** Move home to current city */
	MOVE_HOME: "MOVE_HOME",

	// --- Apartment notary (inside notary sub-menu) ---
	/** Buy an apartment in current city */
	APARTMENT_BUY: "APARTMENT_BUY",

	/** Prefix for claim-rent buttons (followed by apartmentId) */
	APARTMENT_CLAIM_RENT_PREFIX: "APARTMENT_CLAIM_RENT_",

	/** Repay the debt owed at the notary since a death */
	NOTARY_REPAY_DEBT: "NOTARY_REPAY_DEBT",

	// --- Guild domain ---
	/** Guild domain sub-menu */
	GUILD_DOMAIN_MENU: "GUILD_DOMAIN_MENU",

	/** Confirm guild domain purchase or relocation */
	GUILD_DOMAIN_CONFIRM: "GUILD_DOMAIN_CONFIRM",

	/** Prefix for guild domain deposit buttons (followed by amount) */
	GUILD_DOMAIN_DEPOSIT_PREFIX: "GUILD_DOMAIN_DEPOSIT_",

	/** Guild domain deposit all money */
	GUILD_DOMAIN_DEPOSIT_ALL: "GUILD_DOMAIN_DEPOSIT_ALL",

	/** Prefix for guild domain building upgrade buttons (followed by building name) */
	GUILD_DOMAIN_UPGRADE_PREFIX: "GUILD_DOMAIN_UPGRADE_",

	/** Prefix for entering a guild domain building (followed by building name) */
	GUILD_DOMAIN_ENTER_PREFIX: "GUILD_DOMAIN_ENTER_",

	/** Back to guild domain main menu from a building sub-menu */
	GUILD_DOMAIN_BACK: "GUILD_DOMAIN_BACK",

	/** Guild domain shop sub-menu */
	GUILD_DOMAIN_SHOP_MENU: "GUILD_DOMAIN_SHOP_MENU",

	/** Guild domain shelter sub-menu */
	GUILD_DOMAIN_SHELTER_MENU: "GUILD_DOMAIN_SHELTER_MENU",

	/** Guild domain pantry sub-menu */
	GUILD_DOMAIN_PANTRY_MENU: "GUILD_DOMAIN_PANTRY_MENU",

	/** Guild domain training ground sub-menu */
	GUILD_DOMAIN_TRAINING_MENU: "GUILD_DOMAIN_TRAINING_MENU",

	/** Guild domain recruitment office sub-menu */
	GUILD_DOMAIN_RECRUITMENT_MENU: "GUILD_DOMAIN_RECRUITMENT_MENU",

	/** Prefix for the per-food-type buttons on the shop main menu (followed by foodType) */
	GUILD_DOMAIN_SHOP_FOOD_OPEN_PREFIX: "GUILD_DOMAIN_SHOP_FOODOPEN_",

	/** Custom ID for the treasury button on the shop main menu */
	GUILD_DOMAIN_SHOP_TREASURY_OPEN: "GUILD_DOMAIN_SHOP_TREASURY_OPEN",

	/** Prefix for guild domain shop food buy buttons (followed by foodType_amount) */
	GUILD_DOMAIN_SHOP_FOOD_PREFIX: "GUILD_DOMAIN_SHOP_FOOD_",

	/** Prefix for guild domain shop treasury deposit buttons (followed by gross amount) */
	GUILD_DOMAIN_SHOP_DEPOSIT_PREFIX: "GUILD_DOMAIN_SHOP_DEPOSIT_",

	/** Custom ID for the back-to-shop button on the quantity / treasury sub-menus */
	GUILD_DOMAIN_SHOP_QUANTITY_CANCEL: "GUILD_DOMAIN_SHOP_QUANTITY_CANCEL",

	/** Dynamically registered quantity sub-menu (food or treasury) */
	GUILD_DOMAIN_SHOP_QUANTITY_MENU: "GUILD_DOMAIN_SHOP_QUANTITY_MENU",

	/** Dynamically registered post-purchase reimburse menu */
	GUILD_DOMAIN_SHOP_REIMBURSE_MENU: "GUILD_DOMAIN_SHOP_REIMBURSE_MENU",

	/** Prefix for guild domain shop reimburse buttons (followed by gross amount) */
	GUILD_DOMAIN_SHOP_REIMBURSE_PREFIX: "GUILD_DOMAIN_SHOP_REIMBURSE_",

	/** Custom ID used to decline the post-purchase reimbursement prompt */
	GUILD_DOMAIN_SHOP_REIMBURSE_DECLINE: "GUILD_DOMAIN_SHOP_REIMBURSE_DECLINE",

	// --- Guild food shop (non-domain cities) ---
	/** Guild food shop sub-menu */
	GUILD_FOOD_SHOP_MENU: "GUILD_FOOD_SHOP_MENU",

	/** Prefix for food shop buy buttons (followed by foodType_amount) */
	GUILD_FOOD_SHOP_BUY_PREFIX: "GUILD_FOOD_SHOP_BUY_",

	/** Prefix for guild food shop reimburse buttons (followed by gross amount) */
	GUILD_FOOD_SHOP_REIMBURSE_PREFIX: "GUILD_FOOD_SHOP_REIMBURSE_",

	/** Custom ID used to decline reimbursement after a guild food shop purchase */
	GUILD_FOOD_SHOP_REIMBURSE_DECLINE: "GUILD_FOOD_SHOP_REIMBURSE_DECLINE",

	/** Custom ID used for the "stay in city" button across all city sub-menus */
	STAY_IN_CITY: "STAY_IN_CITY",

	/** Dynamically registered confirmation menu used by city sub-menus */
	CITY_CONFIRMATION_MENU: "CITY_CONFIRMATION_MENU",

	/** Confirm the pending city action */
	CITY_CONFIRMATION_CONFIRM: "CITY_CONFIRMATION_CONFIRM",

	/** Cancel the pending city action */
	CITY_CONFIRMATION_CANCEL: "CITY_CONFIRMATION_CANCEL"
} as const;

/**
 * Union of all city menu ids / custom-id constants declared above.
 */
export type ReportCityMenuId = typeof ReportCityMenuIds[keyof typeof ReportCityMenuIds];

/**
 * Semantic button styles shared by every city menu so that buttons with the
 * same role always look the same. Centralised here to avoid each menu picking
 * its own `ButtonStyle` and drifting over time.
 */
export const ReportCityButtonStyles = {
	/** Go back to a parent menu / neutral secondary action */
	BACK: ButtonStyle.Secondary,

	/** Navigate into a sub-menu or open a feature */
	NAVIGATE: ButtonStyle.Primary,

	/** Choose a neutral option without implying a primary action */
	OPTION: ButtonStyle.Secondary,

	/** Confirm / validate a positive action */
	CONFIRM: ButtonStyle.Success,

	/** Confirm an irreversible action such as destroying an item */
	DESTRUCTIVE: ButtonStyle.Danger,

	/** Cancel a pending action (paired with CONFIRM) */
	CANCEL: ButtonStyle.Secondary,

	/** Leave the city entirely (destructive navigation) */
	EXIT: ButtonStyle.Danger,

	/** Stay in the city (neutral) */
	STAY: ButtonStyle.Secondary
} as const;

/**
 * Build the Discord customId for the "claim rent" button of a specific apartment.
 */
export function buildApartmentClaimRentId(apartmentId: number): string {
	return `${ReportCityMenuIds.APARTMENT_CLAIM_RENT_PREFIX}${apartmentId}`;
}

/**
 * Parse the apartment ID from a "claim rent" customId. Returns null when the
 * customId does not match the expected prefix or when the trailing fragment
 * is not a valid positive integer.
 */
export function parseApartmentClaimRentId(customId: string): number | null {
	if (!customId.startsWith(ReportCityMenuIds.APARTMENT_CLAIM_RENT_PREFIX)) {
		return null;
	}
	const apartmentId = Number.parseInt(customId.slice(ReportCityMenuIds.APARTMENT_CLAIM_RENT_PREFIX.length), 10);
	return Number.isInteger(apartmentId) && apartmentId > 0 ? apartmentId : null;
}
