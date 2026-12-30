export enum NumberChangeReason {

	// Default value. Used to detect missing parameters in functions
	NULL,

	/*
	 * Value to use if you don't want to log the information, SHOULDN'T APPEAR IN THE DATABASE
	 * You MUST also comment why you use this constant where you use it
	 */
	IGNORE,

	// Admin
	TEST,
	ADMIN,
	DEBUG,

	// Events
	BIG_EVENT,
	SMALL_EVENT,
	RECEIVE_COIN,

	// Pets
	PET_SELL,
	PET_FEED,
	PET_FREE,

	// Missions
	MISSION_FINISHED,
	MISSION_SHOP,

	// Guild
	GUILD_DAILY,
	GUILD_CREATE,
	GUILD_CONTRIBUTE,
	GUILD_MISSION,

	// Items
	ITEM_SELL,
	DAILY,
	DRINK,

	// Misc
	SHOP,
	CLASS,
	UNLOCK,
	LEVEL_UP,
	RESPAWN,
	NEW_PLAYER,
	FIGHT,
	LEAGUE_REWARD,
	PVE_ISLAND,
	PVE_FIGHT,
	FIGHT_PET_SMALL_EVENT,
	RAGE_EXPLOSION_ACTION,
	JOIN_BOAT,
	REPORT_TOKENS,
	EXPEDITION,
	BLESSING,

	// Cities feature
	INN_MEAL,
	INN_ROOM,
	ENCHANT_ITEM,
	BUY_HOME,
	UPGRADE_HOME,
	MOVE_HOME,
	BLACKSMITH_UPGRADE,
	BLACKSMITH_DISENCHANT,
	HOME_BED,
	COOKING,
	GUILD_DOMAIN_UPGRADE,
	APARTMENT_BUY,
	APARTMENT_RENT_CLAIM,
	ROYAL_BLACKSMITH_UPGRADE,
	ROYAL_BLACKSMITH_UPGRADE_GEMS,
	TOKEN_MERCHANT_CHARITY,
	SCRAP_DEALER_RECYCLE,
	CITY_STAY,
	BLACKSMITH_ENCHANTMENT_TRANSFER,

	// King's challenge
	KING_CHALLENGE,

	// Letters of the king during a newcomer's first week
	ROYAL_MAIL,

	// Health recovered at the end of the sleeping activity
	SLEEP,

	// Spread health loss of an affection
	AFFECTION,

	// Waking up before the end of the sleep
	FORCED_WAKE,

	// Setting off again on sore feet
	SET_OFF,

	// Death rework (#5189): the repair bill of /respawn and the repayments of the debt at the notary
	REPAIR_BILL,
	DEBT_REPAYMENT,
	DOCTOR,

	// Crystals of the veil talisman set by the royal blacksmith (#5196)
	VEIL_SETTING,

	// Karma changed by a choice of a small event (#5188)
	ALTAR_SMALL_EVENT,
	BAD_PET_SMALL_EVENT,
	PET_FOOD_SMALL_EVENT,
	LOTTERY_SMALL_EVENT,
	INTERACT_OTHER_PLAYERS_SMALL_EVENT,

	// Real sky
	SKY,

	// Boat leaving the PVE island
	REINFORCE_SAIL
}

export enum ShopItemType {
	DAILY_POTION,
	RANDOM_ITEM,
	ALTERATION_HEAL,
	FULL_REGEN,
	SLOT_EXTENSION,
	MONEY_MOUTH_BADGE,
	COMMON_FOOD,
	HERBIVOROUS_FOOD,
	CARNIVOROUS_FOOD,
	ULTIMATE_FOOD,
	MONEY,
	TREASURE,
	KINGS_FAVOR,
	SKIP_MISSION,
	LOVE_POINTS_VALUE,
	SMALL_GUILD_XP,
	ENERGY_HEAL,
	BIG_GUILD_XP,
	QUEST_MASTER_BADGE,
	TOKEN,
	PLANT_SLOT_EXTENSION,
	WEEKLY_PLANT_TIER_1,
	WEEKLY_PLANT_TIER_2,
	WEEKLY_PLANT_TIER_3,
	MARKET_ANALYSIS,
	WOOD_COMMON_BUNDLE,
	WOOD_UNCOMMON_BUNDLE,
	RANDOM_MATERIAL_PACK,
	REMOTE_HARVEST_TALISMAN,
	TOKEN_CHARITY,
	REMEDY_HERBAL_TEA,
	REMEDY_MOON_INFUSION,
	REMEDY_FIERY_BROTH,
	REMEDY_STEW,
	REMEDY_POULTICE,
	REMEDY_CRYSTAL_OINTMENT,
	REMEDY_HOT_SOUP,
	REMEDY_HEALING_BALM
}

export const ShopItemTypeToString: Record<ShopItemType, string> = {
	[ShopItemType.DAILY_POTION]: "dailyPotion",
	[ShopItemType.RANDOM_ITEM]: "randomItem",
	[ShopItemType.ALTERATION_HEAL]: "alterationHeal",
	[ShopItemType.FULL_REGEN]: "fullRegen",
	[ShopItemType.SLOT_EXTENSION]: "slotExtension",
	[ShopItemType.MONEY_MOUTH_BADGE]: "moneyMouthBadge",
	[ShopItemType.COMMON_FOOD]: "commonFood",
	[ShopItemType.HERBIVOROUS_FOOD]: "herbivorousFood",
	[ShopItemType.CARNIVOROUS_FOOD]: "carnivorousFood",
	[ShopItemType.ULTIMATE_FOOD]: "ultimateFood",
	[ShopItemType.MONEY]: "money",
	[ShopItemType.TREASURE]: "treasure",
	[ShopItemType.KINGS_FAVOR]: "kingsFavor",
	[ShopItemType.SKIP_MISSION]: "skipMission",
	[ShopItemType.LOVE_POINTS_VALUE]: "lovePointsValue",
	[ShopItemType.SMALL_GUILD_XP]: "smallGuildXp",
	[ShopItemType.ENERGY_HEAL]: "energyHeal",
	[ShopItemType.BIG_GUILD_XP]: "bigGuildXp",
	[ShopItemType.QUEST_MASTER_BADGE]: "questMasterBadge",
	[ShopItemType.TOKEN]: "token",
	[ShopItemType.PLANT_SLOT_EXTENSION]: "plantSlotExtension",
	[ShopItemType.WEEKLY_PLANT_TIER_1]: "weeklyPlantTier1",
	[ShopItemType.WEEKLY_PLANT_TIER_2]: "weeklyPlantTier2",
	[ShopItemType.WEEKLY_PLANT_TIER_3]: "weeklyPlantTier3",
	[ShopItemType.MARKET_ANALYSIS]: "marketAnalysis",
	[ShopItemType.WOOD_COMMON_BUNDLE]: "woodCommonBundle",
	[ShopItemType.WOOD_UNCOMMON_BUNDLE]: "woodUncommonBundle",
	[ShopItemType.RANDOM_MATERIAL_PACK]: "randomMaterialPack",
	[ShopItemType.REMOTE_HARVEST_TALISMAN]: "remoteHarvestTalisman",
	[ShopItemType.TOKEN_CHARITY]: "tokenCharity",
	[ShopItemType.REMEDY_HERBAL_TEA]: "remedyHerbalTea",
	[ShopItemType.REMEDY_MOON_INFUSION]: "remedyMoonInfusion",
	[ShopItemType.REMEDY_FIERY_BROTH]: "remedyFieryBroth",
	[ShopItemType.REMEDY_STEW]: "remedyStew",
	[ShopItemType.REMEDY_POULTICE]: "remedyPoultice",
	[ShopItemType.REMEDY_CRYSTAL_OINTMENT]: "remedyCrystalOintment",
	[ShopItemType.REMEDY_HOT_SOUP]: "remedyHotSoup",
	[ShopItemType.REMEDY_HEALING_BALM]: "remedyHealingBalm"
};
