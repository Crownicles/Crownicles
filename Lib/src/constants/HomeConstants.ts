import { TimeConstants } from "./TimeConstants";

export type ChestAction = typeof HomeConstants.CHEST_ACTIONS[keyof typeof HomeConstants.CHEST_ACTIONS];

export type UpgradeStationLimit = typeof HomeConstants.UPGRADE_STATION_LIMITS[keyof typeof HomeConstants.UPGRADE_STATION_LIMITS];

export abstract class HomeConstants {
	/**
	 * Flat price (in coins) to move an existing home to a different city.
	 * Independent of the home's level and the target city.
	 */
	public static readonly MOVE_HOME_PRICE_DEFAULT = 15_000;

	/**
	 * Reduced price applied when the target city is one of the least-populated cities.
	 * Acts as a soft incentive against player concentration in popular cities.
	 */
	public static readonly MOVE_HOME_PRICE_LEAST_POPULATED = 1_000;

	public static readonly CHEST_ACTIONS = {
		DEPOSIT: "deposit",
		WITHDRAW: "withdraw",
		SWAP: "swap"
	} as const;

	public static readonly CHEST_ERRORS = {
		INVALID: "invalid",
		CHEST_FULL: "chestFull",
		INVENTORY_FULL: "inventoryFull"
	} as const;

	public static readonly PLANT_TRANSFER_ACTIONS = {
		DEPOSIT: "plantDeposit",
		WITHDRAW: "plantWithdraw"
	} as const;

	public static readonly PLANT_TRANSFER_ERRORS = {
		INVALID: "invalid",
		STORAGE_FULL: "storageFull",
		NO_EMPTY_SLOT: "noEmptySlot",
		NOT_FOUND: "notFound"
	} as const;

	/** Why the home's upgrade station hands a weapon or armor back. */
	public static readonly UPGRADE_STATION_LIMITS = {
		HOME_LEVEL: "homeLevel",
		RARITY: "rarity",
		MAXED: "maxed"
	} as const;

	/**
	 * Threshold for advanced upgrade level features.
	 * Homes with maxItemUpgradeLevel >= this value get "advanced" description.
	 */
	public static readonly ADVANCED_UPGRADE_LEVEL_THRESHOLD = 2;

	/**
	 * Flat daily rent (in coins) earned by any apartment regardless of its purchase price.
	 */
	public static readonly DAILY_RENT = 212;

	/**
	 * Minimum amount of accumulated rent (coins) the player must reach before
	 * the notary lets them claim it. Below this, the notary asks them to come back later.
	 */
	public static readonly MIN_RENT_TO_CLAIM = 100;

	/**
	 * Maximum effective home level used by the apartment's remote bed.
	 * An apartment never offers more than a level-4 bed regeneration even if the
	 * player's main home is higher.
	 */
	public static readonly APARTMENT_BED_LEVEL_CAP = 4;

	/**
	 * Hours between two uses of any bed
	 */
	public static readonly BED_COOLDOWN_HOURS = 8;

	/**
	 * Cooldown (in milliseconds) between two uses of any bed (home, apartment, inn, a bed offered by an event).
	 */
	public static readonly BED_COOLDOWN_MS = HomeConstants.BED_COOLDOWN_HOURS * TimeConstants.MS_TIME.HOUR;
}
