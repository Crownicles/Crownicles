/**
 * Constants for home menu IDs.
 * These are used as custom IDs for Discord select menus and buttons.
 */
import { HomeNestedMenuIds } from "../../../../../../Lib/src/constants/HomeNestedMenuIds";

export const HomeMenuIds = {
	// --- Menus ---
	/** Main home menu */
	MAIN_MENU: "HOME_MAIN_MENU",

	/** Home menu (navigation key) */
	HOME_MENU: HomeNestedMenuIds.HOME,

	/** Manage home menu (notary) */
	MANAGE_HOME_MENU: "MANAGE_HOME_MENU",

	/** Upgrade station feature menu */
	UPGRADE_STATION_MENU: HomeNestedMenuIds.UPGRADE_STATION,

	// --- Navigation ---
	/** Option to leave the home and return to city */
	LEAVE_HOME: "LEAVE_HOME",

	/** Option to go back to the main home menu */
	BACK_TO_HOME: "BACK_TO_HOME",

	/** Back to items list button */
	UPGRADE_BACK_TO_ITEMS: "BACK_TO_ITEMS",

	// --- Prefixes ---
	/** Prefix for upgrade item selection */
	UPGRADE_ITEM_PREFIX: "UPGRADE_ITEM_",

	/** Prefix for upgrade confirmation */
	UPGRADE_CONFIRM_PREFIX: "CONFIRM_UPGRADE_",

	/** Prefix for item detail sub-menu */
	UPGRADE_ITEM_DETAIL_PREFIX: "UPGRADE_ITEM_DETAIL_",

	// --- Chest feature ---
	/** Chest feature menu */
	CHEST_MENU: "HOME_CHEST_MENU",

	/** Prefix for chest category selection */
	CHEST_CATEGORY_PREFIX: "CHEST_CAT_",

	/** Prefix for chest deposit action */
	CHEST_DEPOSIT_PREFIX: "CHEST_DEPOSIT_",

	/** Prefix for chest withdraw action */
	CHEST_WITHDRAW_PREFIX: "CHEST_WITHDRAW_",

	/** Back to chest categories */
	CHEST_BACK_TO_CATEGORIES: "CHEST_BACK_CATEGORIES",

	/** Prefix for chest category detail sub-menu */
	CHEST_CATEGORY_DETAIL_PREFIX: "CHEST_CAT_DETAIL_",

	/** Prefix for chest swap action (step 1: select inventory item) */
	CHEST_SWAP_SELECT_PREFIX: "CHEST_SWAP_SEL_",

	/** Prefix for chest swap target (step 2: select chest item to swap with) */
	CHEST_SWAP_TARGET_PREFIX: "CHEST_SWAP_TGT_",

	/** Prefix for chest swap target sub-menu */
	CHEST_SWAP_MENU_PREFIX: "CHEST_SWAP_MENU_",

	/** Back to category detail from swap menu */
	CHEST_BACK_TO_DETAIL_PREFIX: "CHEST_BACK_DETAIL_",

	/** Chest plant tab */
	CHEST_PLANT_TAB: "CHEST_PLANT_TAB",

	/** Prefix for chest plant deposit (player -> home) */
	CHEST_PLANT_DEPOSIT_PREFIX: "CHEST_PLANT_DEP_",

	/** Prefix for chest plant withdraw (home -> player) */
	CHEST_PLANT_WITHDRAW_PREFIX: "CHEST_PLANT_WDR_",

	/** Prefix for chest plant tab pagination (target page number appended) */
	CHEST_PLANT_PAGE_PREFIX: "CHEST_PLANT_PG_",

	// --- Garden feature ---
	/** Garden feature menu */
	GARDEN_MENU: HomeNestedMenuIds.GARDEN,

	/** Harvest all ready plants */
	GARDEN_HARVEST: "GARDEN_HARVEST",

	/** Water the garden (advance growth) */
	GARDEN_WATER: "GARDEN_WATER",

	/** Prefix for planting in a specific slot */
	GARDEN_PLANT_PREFIX: "GARDEN_PLANT_",

	/** View plant storage */
	GARDEN_STORAGE: "GARDEN_STORAGE",

	/** Back to garden from storage */
	GARDEN_BACK: "GARDEN_BACK",

	/** Put away the Cœur Sylvestre talisman (closes /garden menu) */
	GARDEN_PUT_AWAY_TALISMAN: "GARDEN_PUT_AWAY_TALISMAN",

	/** Open the compost sub-menu */
	GARDEN_COMPOST: "GARDEN_COMPOST",

	/** Compost selection sub-menu */
	GARDEN_COMPOST_MENU: "GARDEN_COMPOST_MENU",

	/** Confirm sub-menu for a specific plant + quantity */
	GARDEN_COMPOST_CONFIRM_MENU: "GARDEN_COMPOST_CONFIRM_MENU",

	/** Prefix for selecting which plant to compost (plantId appended) */
	GARDEN_COMPOST_SELECT_PREFIX: "GARDEN_COMPOST_SEL_",

	/** Cancel compost confirmation */
	GARDEN_COMPOST_CANCEL: "GARDEN_COMPOST_CANCEL",

	/** Back to compost plant selection from confirmation */
	GARDEN_COMPOST_CONFIRM_CANCEL: "GARDEN_COMPOST_CANCEL_CONFIRM",

	/** Prefix for confirming compost (quantity + "_" + plantId appended) */
	GARDEN_COMPOST_CONFIRM_PREFIX: "GARDEN_COMPOST_CONFIRM_",

	// --- Cooking feature ---
	/** Cooking feature menu */
	COOKING_MENU: "HOME_COOKING_MENU",

	/** Ignite furnace button */
	COOKING_IGNITE: "COOKING_IGNITE",

	/** Revive furnace button */
	COOKING_REVIVE: "COOKING_REVIVE",

	/** Prefix for craft action on a slot */
	COOKING_CRAFT_PREFIX: "COOKING_CRAFT_",

	/** Confirm rare wood usage */
	COOKING_WOOD_CONFIRM: "COOKING_WOOD_CONFIRM",

	/** Cancel rare wood usage */
	COOKING_WOOD_CANCEL: "COOKING_WOOD_CANCEL",

	/** Prefix for pin action on a slot */
	COOKING_PIN_PREFIX: "COOKING_PIN_",

	/** Unpin recipe button */
	COOKING_UNPIN: "COOKING_UNPIN",

	/** Select menu managing the specialties of a master chef */
	COOKING_SPECIALTY_SELECT: "COOKING_SPECIALTY_SELECT",

	/** Prefix of the option making a slot recipe a specialty ("slotIndex:recipeId" appended) */
	COOKING_SPECIALTY_SET_PREFIX: "COOKING_SPECIALTY_SET_",

	/** Prefix of the option removing a specialty ("slotIndex:recipeId" appended) */
	COOKING_SPECIALTY_REMOVE_PREFIX: "COOKING_SPECIALTY_REMOVE_",

	// --- Feature IDs ---
	/** Garden feature identifier */
	FEATURE_GARDEN: "garden",

	FEATURE_BED: "bed",

	/** Chest feature identifier */
	FEATURE_CHEST: "chest",

	/** Cooking feature identifier */
	FEATURE_COOKING: "cooking"
} as const;
