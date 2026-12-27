import type { KarmaTier } from "../../constants/KarmaConstants";
import { SailDamage } from "../../constants/SailConstants";
import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import {
	ChestSlotsPerCategory, InventoryCapacity
} from "../../types/HomeFeatures";
import {
	ChestAction, HomeConstants
} from "../../constants/HomeConstants";
import { GardenConstants } from "../../constants/GardenConstants";
import {
	GuildBuilding, GuildDomainError
} from "../../constants/GuildDomainConstants";
import { ItemSlot } from "../../types/ItemSlot";
import { OnboardingMissionId } from "../../constants/OnboardingConstants";
import { CookingOutputTypeValue } from "../../constants/CookingConstants";
import { PlantId } from "../../constants/PlantConstants";
import {
	PlantStorageEntry, PlayerPlantSlotEntry
} from "../../types/PlantStorageEntry";
import { PetFood } from "../../types/PetFood";
import { MaterialQuantity } from "../../types/MaterialQuantity";
import { ApartmentLocationRef } from "../../types/ApartmentLocation";
import { AffectionSheet } from "../../types/AffectionSheet";
import type { ExtraDamage } from "../../types/AlterationTypes";
import type { PlayerAffectionFallenPacket } from "../events/PlayerAffectionFallenPacket";
import type { PlayerAlterationEndedPacket } from "../events/PlayerAlterationEndedPacket";
import {
	FinalPveBossId, PveBossLeaderboardEntry, PveBossNewRecord, PveBossPersonalRecord
} from "../../types/PveBossRecord";
import type { CookingRecipeId } from "../../types/CookingRecipe";
import type { SetOffRefusal } from "../../constants/AlterationConstants";
export {
	CookingSlotData, CookingCraftErrors, CookingCraftError, PinnedRecipeInfo, RecipeIngredients, CookingMenuSnapshot, FurnaceWood,
	CookingSpecialtyInfo, CookingSpecialtyErrors, CookingSpecialtyError, CookingSlotRecipeRef
} from "../../types/CookingTypes";
import {
	CookingCraftError, CookingMenuSnapshot, CookingSpecialtyError, FurnaceWood, RecipeDisplayInfo
} from "../../types/CookingTypes";
import { HealthAlertData } from "../../types/HealthAlertData";

export type ChestError = typeof HomeConstants.CHEST_ERRORS[keyof typeof HomeConstants.CHEST_ERRORS];
export type { ChestAction } from "../../constants/HomeConstants";

export type GardenError = typeof GardenConstants.GARDEN_ERRORS[keyof typeof GardenConstants.GARDEN_ERRORS];

export type PlantTransferAction = typeof HomeConstants.PLANT_TRANSFER_ACTIONS[keyof typeof HomeConstants.PLANT_TRANSFER_ACTIONS];

export type PlantTransferError = typeof HomeConstants.PLANT_TRANSFER_ERRORS[keyof typeof HomeConstants.PLANT_TRANSFER_ERRORS];

export type { ItemSlot };

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportPacketReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTravelSummaryRes extends CrowniclesPacket {
	startMap!: {
		id: number;
		type: string;
	};

	endMap!: {
		id: number;
		type: string;
	};

	startTime!: number;

	arriveTime!: number;

	/** What the next stop counts from: the departure, the last small event or the end of an alteration. */
	lastStopTime!: number;

	nextStopTime!: number;

	isOnBoat!: boolean;

	effect?: string;

	effectDuration?: number;

	effectEndTime?: number;

	points!: {
		show: boolean;
		cumulated: number;
	};

	energy!: {
		show: boolean;
		current: number;
		max: number;
	};

	lastSmallEventId?: string;

	tokens?: {
		cost: number;
		canAfford: boolean;
	};

	// The sheet of the affection of the player while it lasts
	affectionSheet?: AffectionSheet;

	// The sleeping player can wake up now ({@link CommandReportWakeUpPacketReq}), tired for this long at least
	wakeUp?: {
		tiredDuration: number;

		// The affection of the player the tiredness only prolongs
		prolongedAffection?: ProlongedAffectionData;
	};

	// The player with sore feet can set off again now ({@link CommandReportSetOffPacketReq}), for this health
	setOff?: SetOffCostData;

	// The boat leaving the PVE island goes faster once its sail is reinforced ({@link CommandReportReinforceSailPacketReq})
	sail?: {
		canReinforce: boolean;
	};

	isInCity!: boolean;

	// Alert when the health of the player makes death a threat
	healthAlert?: HealthAlertData;

	// Debt owed at the notary since a death, present while it is not repaid
	debt?: number;

	// Additional money needed to settle at the next city, zero if already affordable
	debtShortfall?: number;

	/** The tutorial mission the player is on, so that the advice of the report tells how to do it */
	onboardingMission?: OnboardingMissionId;
}

/**
 * An affection of the player with its normal end
 */
export type TimedAffectionData = {
	id: string;
	endTime: number;
	pendingTrigger?: AffectionSheet["pendingTrigger"];
};

/**
 * The affection of the player an exit only prolongs instead of giving its own (a choice never cures), and by how many
 * milliseconds
 */
export type ProlongedAffectionData = {
	id: string;
	extension: number;
};

/**
 * What setting off again on sore feet costs now, Fragile included: refused when the health does not exceed it
 */
export type SetOffCostData = {
	healthCost: number;
	canSetOff: boolean;

	// The affection of the player the slowness only prolongs
	prolongedAffection?: ProlongedAffectionData;
};

/**
 * Wake up before the end of the sleep: the travel goes on, the player is tired. Sent from the report or from the
 * refusal of a command
 */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportWakeUpPacketReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportWakeUpRes extends CrowniclesPacket {
	recovery?: Pick<PlayerAlterationEndedPacket, "healthRecovered" | "healthAffectionShare">;

	affectionNotice?: PlayerAffectionFallenPacket;

	// The affection of the player once awake: the tiredness, or what it fused into
	affection!: TimedAffectionData;
}

/**
 * The player is no longer asleep
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportWakeUpRefusedRes extends CrowniclesPacket {}

/**
 * Set off again on sore feet, for health: the travel goes on, the player is slow. Sent from the report or from the
 * refusal of a command
 */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportSetOffPacketReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportSetOffRes extends CrowniclesPacket {
	affectionNotice?: PlayerAffectionFallenPacket;

	healthLost!: number;

	extraDamage?: ExtraDamage;

	// The affection of the player once on the road: the slowness, or what it fused into
	affection!: TimedAffectionData;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportSetOffRefusedRes extends CrowniclesPacket {
	reason!: SetOffRefusal;

	// The cost at the moment of the refusal, when the health is too low
	cost?: SetOffCostData;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportMonsterRewardRes extends CrowniclesPacket {
	money!: number;

	moneyBlessingBonus?: number;

	experience!: number;

	guildXp!: number;

	guildPoints!: number;

	petReaction?: {
		reactionType: string;
		loveDelta: number;
		petId: number;
		petSex: string;
		petNickname?: string;
	};

	materialLoot?: MaterialQuantity[];

	/**
	 * Cooking recipe learned from the notes left by a defeated island boss.
	 */
	discoveredRecipe?: RecipeDisplayInfo;

	bossRecord?: PveBossNewRecord;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportErrorNoMonsterRes extends CrowniclesPacket {

}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRefusePveFightRes extends CrowniclesPacket {

}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportChooseDestinationRes extends CrowniclesPacket {
	mapId!: number;

	mapTypeId!: string;

	tripDuration!: number;

	/**
	 * The player did not pick this destination: an event outcome sent them back where they came from.
	 */
	isGoingBack?: boolean;

	/**
	 * Points credited for the time spent in the city the player is leaving
	 */
	cityStayScore?: number;

	/**
	 * The affection that drew this destination at random
	 */
	randomDestinationAffectionId?: string;

	/**
	 * The player let the question run out: this destination was drawn for them
	 */
	isUnanswered?: boolean;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBigEventResultRes extends CrowniclesPacket {
	moneyBlessingBonus?: number;

	extraDamage?: ExtraDamage;

	debtNowRepayable?: boolean;

	affectionNotice?: PlayerAffectionFallenPacket;

	eventId!: number;

	possibilityId!: string;

	outcomeId!: string;

	score!: number;

	experience!: number;

	effect?: {
		name: string;
		time: number;
	};

	health!: number;

	money!: number;

	energy!: number;

	gems!: number;

	tokens!: number;

	/**
	 * Materials won (positive quantity) or consumed (negative quantity)
	 */
	materials?: {
		materialId: number;
		quantity: number;
	}[];

	/**
	 * Love points won (positive) or lost (negative) by the player's pet: the front only shows whether the bond grows or weakens
	 */
	petLove?: number;

	/**
	 * Karma won (positive) or lost (negative) by the player: the front only shows whether it improves or worsens
	 */
	karma?: number;

	/**
	 * What people know of the player after the change of karma, sent with it
	 */
	karmaTier?: KarmaTier;

	oneshot!: boolean;

	// The affection that drew the possibility at random instead of the choice of the player
	randomChoiceAffectionId?: string;
}

/**
 * Result of the fight an outcome of a big event triggered, sent once the fight is over
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBigEventFightResultRes extends CrowniclesPacket {
	moneyBlessingBonus?: number;

	extraDamage?: ExtraDamage;

	debtNowRepayable?: boolean;

	affectionNotice?: PlayerAffectionFallenPacket;

	eventId!: number;

	possibilityId!: string;

	outcomeId!: string;

	monsterId!: string;

	won!: boolean;

	// The affection that made the player flee the fight: it counts as a defeat
	fledAffectionId?: string;

	experience!: number;

	effect?: {
		name: string;
		time: number;
	};

	health!: number;

	money!: number;

	// Score shown with the outcome and lost because the player died in its fight
	lostScore?: number;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportUseTokensPacketReq extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUseTokensAcceptPacketRes extends CrowniclesPacket {
	tokensSpent!: number;

	isArrived!: boolean;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUseTokensRefusePacketRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportReinforceSailPacketReq extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportReinforceSailAcceptPacketRes extends CrowniclesPacket {
	damage!: SailDamage;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportReinforceSailRefusePacketRes extends CrowniclesPacket {
}

/**
 * The boat arrived or the materials are gone since the offer: nothing is spent
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportReinforceSailUnavailablePacketRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantBoughtRes extends CrowniclesPacket {
	amount!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantTooMuchRes extends CrowniclesPacket {
	/** When the purchase limits allow buying again, as an absolute timestamp */
	nextPurchaseAt?: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantFullRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantRefuseRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantCannotAffordRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantCharityRes extends CrowniclesPacket {
	amount!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportTokenMerchantCharityAlreadyUsedRes extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportStayInCity extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportDoctorRes extends CrowniclesPacket {
	health!: number;

	moneySpent!: number;

	curedAffectionId?: string;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportEatInnMealRes extends CrowniclesPacket {
	energy!: number;

	moneySpent!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportEatInnMealCooldownRes extends CrowniclesPacket {
	nextAvailableAt!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportSleepRoomRes extends CrowniclesPacket {
	roomId!: string;

	health!: number;

	moneySpent!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportNotEnoughMoneyRes extends CrowniclesPacket {
	missingMoney!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportEnchantNotEnoughCurrenciesRes extends CrowniclesPacket {
	missingMoney!: number;

	missingGems!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportItemCannotBeEnchantedRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportItemEnchantedRes extends CrowniclesPacket {
	enchantmentId!: string;

	enchantmentType!: string;
}

/** The enchanter removed an enchantment for free */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportEnchanterDisenchantRes extends CrowniclesPacket {
	enchantmentId!: string;

	enchantmentType!: string;
}

/** The offer confirmed by the player no longer matches the current state of the game: nothing was spent */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportCityOfferChangedRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportCityInventoryFullRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBuyHomeRes extends CrowniclesPacket {
	cost!: number;

	level!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUpgradeHomeRes extends CrowniclesPacket {
	cost!: number;

	level!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportMoveHomeRes extends CrowniclesPacket {
	cost!: number;

	level!: number;

	/** Amount of accumulated apartment rent applied as discount on the move price. Omitted when 0. */
	rentDeducted?: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUpgradeItemRes extends CrowniclesPacket {
	itemCategory!: number;

	itemId!: number;

	newItemLevel!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUpgradeItemMissingMaterialsRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportUpgradeItemMaxLevelRes extends CrowniclesPacket {}

/** The targeted inventory slot no longer holds the equipment shown when the city menu was opened (chest, inventory switch...). */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportEquipmentChangedRes extends CrowniclesPacket {}

// Blacksmith packets

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBlacksmithUpgradeRes extends CrowniclesPacket {
	itemCategory!: number;

	itemId!: number;

	newItemLevel!: number;

	/** Total gold spent (upgrade cost + materials if bought) */
	totalCost!: number;

	/** Whether materials were purchased from the blacksmith */
	boughtMaterials!: boolean;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBlacksmithNotEnoughMoneyRes extends CrowniclesPacket {
	/** Amount of money missing */
	missingMoney!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBlacksmithMissingMaterialsRes extends CrowniclesPacket {}

/** The blacksmith moved an enchantment from one equipment to another */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBlacksmithEnchantmentTransferRes extends CrowniclesPacket {
	enchantmentId!: string;

	enchantmentType!: string;

	/** Gold cost paid for the transfer */
	cost!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportScrapDealerRecycleRes extends CrowniclesPacket {
	itemId!: number;

	itemCategory!: number;

	itemLevel!: number;

	materialLoot!: MaterialQuantity[];

	moneyGained!: number;

	moneyBlessingBonus?: number;
}

// Royal Blacksmith packets — special NPC at the royal castle that only upgrades items to level 5.

/** Successful Royal Blacksmith upgrade to level 5. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithUpgradeRes extends CrowniclesPacket {
	itemCategory!: number;

	itemId!: number;

	/** Gold cost component of the total. */
	upgradeCost!: number;

	/** Gold spent on materials bought from the Royal Blacksmith (0 if none). */
	materialsCost!: number;

	/** Gem cost (separate from gold). */
	gemCost!: number;

	/** Whether materials were purchased from the Royal Blacksmith. */
	boughtMaterials!: boolean;
}

/** Royal Blacksmith set the crystals of the veil talisman. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithVeilSettingRes extends CrowniclesPacket {
	price!: number;
}

/** Royal Blacksmith refused the upgrade because the player has insufficient gold. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithNotEnoughMoneyRes extends CrowniclesPacket {
	missingMoney!: number;
}

/** Royal Blacksmith refused because the player has insufficient gems. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithNotEnoughGemsRes extends CrowniclesPacket {
	missingGems!: number;
}

/** Royal Blacksmith refused because the player is missing materials and did not buy them. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithMissingMaterialsRes extends CrowniclesPacket {}

/**
 * Royal Blacksmith upgraded a low-rarity (< RARE) item to level 5 and granted the
 * `SENTIMENTAL_CRAFTER` badge to the player (first time).
 * Sent in addition to the upgrade success packet.
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithMockBadgeGivenRes extends CrowniclesPacket {}

/**
 * Royal Blacksmith upgraded a low-rarity item to level 5 again — player already
 * had the badge, so they get nothing but extra mockery.
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportRoyalBlacksmithMockBadgeAlreadyOwnedRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportHomeBedRes extends CrowniclesPacket {
	health!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportHomeBedAlreadyFullRes extends CrowniclesPacket {}

/**
 * A tired player took a bed during its cooldown: they only catch up the sleep they skipped, without the health of the bed
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportCatchUpSleepRes extends CrowniclesPacket {
	sleepMinutes!: number;

	// The price of the inn room, absent for the bed of the home
	moneySpent?: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportBedCooldownRes extends CrowniclesPacket {
	/** UNIX timestamp (ms) at which the player can use a bed again */
	nextAvailableAt!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportApartmentBuyRes extends CrowniclesPacket implements ApartmentLocationRef {
	cityId!: string;

	mapLocationId!: number;

	cost!: number;

	/** Rented out from the start, because the player's home stands in the same city. */
	isRented!: boolean;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportApartmentClaimRentRes extends CrowniclesPacket implements ApartmentLocationRef {
	cityId!: string;

	mapLocationId!: number;

	rentClaimed!: number;
}

/**
 * The player repaid their debt at the notary with the money they carried
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportNotaryDebtRepaidRes extends CrowniclesPacket {
	repaid!: number;

	// Debt left, 0 when repaid in full
	debt!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportApartmentClaimRentTooLowRes extends CrowniclesPacket implements ApartmentLocationRef {
	cityId!: string;

	mapLocationId!: number;

	currentRent!: number;

	minRequired!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportApartmentAlreadyOwnedRes extends CrowniclesPacket implements ApartmentLocationRef {
	cityId!: string;

	mapLocationId!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportApartmentRequiresHomeRes extends CrowniclesPacket implements ApartmentLocationRef {
	cityId!: string;

	mapLocationId!: number;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportHomeChestInfoReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportHomeChestActionReq extends CrowniclesPacket {
	action!: ChestAction;

	/** The inventory slot (for deposit/swap) or chest slot (for withdraw) */
	slot!: number;

	itemCategory!: number;

	/** The chest slot to swap with (only for swap action, -1 otherwise) */
	chestSlot!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportHomeChestActionRes extends CrowniclesPacket {
	/** Whether the action succeeded */
	success!: boolean;

	/** Error type if failed */
	error?: ChestError;

	/** Refreshed chest items list */
	chestItems!: ItemSlot[];

	/** Refreshed depositable items from inventory */
	depositableItems!: ItemSlot[];

	/** Slots per category (unchanged but included for completeness) */
	slotsPerCategory!: ChestSlotsPerCategory;

	/** Regular slots include equipment. Only a remedy can use the separate pocket. */
	inventoryCapacity!: InventoryCapacity;

	plantStorage?: PlantStorageEntry[];

	playerPlantSlots?: PlayerPlantSlotEntry[];

	plantMaxCapacity?: number;
}

// Garden packets

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportGardenHarvestReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGardenHarvestRes extends CrowniclesPacket {
	/** Number of plants successfully stored in the chest */
	plantsHarvested!: number;

	/** Number of plants that didn't fit and were composted */
	plantsComposted!: number;

	/** Materials generated from composting (plantId -> materialId) */
	compostResults!: {
		plantId: PlantId;
		materialId: number;
	}[];

	/** Updated plant storage after harvest */
	plantStorage!: PlantStorageEntry[];

	/** Slots that were harvested (reset to growing) */
	harvestedSlots!: number[];
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportGardenPlantReq extends CrowniclesPacket {
	/** The garden slot to plant in */
	gardenSlot!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGardenPlantRes extends CrowniclesPacket {
	/** The plant type that was planted */
	plantId!: PlantId;

	/** The garden slot that was planted */
	gardenSlot!: number;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportGardenWaterReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGardenWaterRes extends CrowniclesPacket {
	/** Number of growing slots whose growth was advanced */
	slotsWatered!: number;

	/** Unix-ms timestamp at which the next watering becomes available */
	nextWateringAvailableAt!: number;

	/** Number of slots that became ready thanks to this watering */
	slotsBecameReady!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGardenErrorRes extends CrowniclesPacket {
	error!: GardenError;

	/** Unix-ms timestamp at which the action becomes available again (when applicable, e.g. on cooldown) */
	availableAt?: number;
}

/**
 * Result packet for a successful manual compost action.
 * Sent when the player confirms composting N plants from the home storage,
 * which terminates the `/rapport` command (mirror of the shop purchase flow).
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportGardenCompostRes extends CrowniclesPacket {
	/** The plant type that was composted */
	plantId!: PlantId;

	/** Number of plants composted (equals materials.length) */
	quantity!: number;

	/** Materials produced — one per composted plant, picked at random in `plant.compostMaterials` */
	materials!: number[];
}

/**
 * Error packet for the manual compost flow, raised when the storage no longer
 * holds enough plants of the requested type (typically due to a concurrent
 * shard composting / harvesting between the menu render and confirmation).
 * Kept distinct from {@link CommandReportGardenErrorRes} because the manual
 * compost flow terminates `/rapport` via a reaction collector, so its response
 * packets must not be picked up by the async-request/response handlers used
 * by harvest / water / plant.
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportGardenCompostNotEnoughPlantsRes extends CrowniclesPacket {
	plantId!: PlantId;

	quantity!: number;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportPlantTransferReq extends CrowniclesPacket {
	/** The transfer action: deposit or withdraw */
	action!: PlantTransferAction;

	/** The plant type to transfer (required for withdraw; ignored for deposit) */
	plantId!: PlantId | 0;

	/** The player slot involved (for deposit: source slot; for withdraw: target slot) */
	playerSlot!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportPlantTransferRes extends CrowniclesPacket {
	success!: boolean;

	error?: PlantTransferError;

	/** Updated plant storage after transfer */
	plantStorage!: PlantStorageEntry[];

	/** Updated player plant slots after transfer */
	playerPlantSlots!: PlayerPlantSlotEntry[];
}

// ---- Cooking packets ----

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingIgniteReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingWoodConfirmReq extends CrowniclesPacket {
	woodMaterialId!: number;

	woodRarity!: number;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingWoodConfirmRes extends CrowniclesPacket {
	accepted!: boolean;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingIgniteRes extends CrowniclesPacket {
	woodConsumed!: boolean;

	woodMaterialId!: number;

	menu!: CookingMenuSnapshot;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingNoWoodRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingUnavailableRes extends CrowniclesPacket {}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingReviveReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingReviveRes extends CrowniclesPacket {
	woodConsumed!: boolean;

	woodMaterialId!: number;

	menu!: CookingMenuSnapshot;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingCraftReq extends CrowniclesPacket {
	slotIndex!: number;

	/**
	 * Recipe shown in the menu snapshot that produced this request. Core uses
	 * it as an optimistic-concurrency guard before consuming ingredients.
	 */
	recipeId!: CookingRecipeId;
}

export interface CraftPetFoodResult {
	type: PetFood;
	quantity: number;
	storedQuantity: number;
	fedFromSurplus?: boolean;
	surplusMaterialId?: number;
	surplusMaterialQuantity?: number;
}

export interface CraftMaterialResult {
	materialId: number;
	quantity: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingCraftRes extends CrowniclesPacket {
	success!: boolean;

	recipeId!: string;

	wasSecret!: boolean;

	outputType!: CookingOutputTypeValue;

	potionId?: number;

	petFood?: CraftPetFoodResult;

	material?: CraftMaterialResult;

	failedPotionId?: number;

	cookingXpGained!: number;

	cookingLevelUp!: boolean;

	newCookingLevel?: number;

	newCookingGrade?: string;

	masterChefBadgeEarned?: boolean;

	materialSaved?: number;

	bonusOutput?: boolean;

	discoveredRecipes?: RecipeDisplayInfo[];

	error?: CookingCraftError;

	menu!: CookingMenuSnapshot;
}

// ---- Cooking menu & pin packets ----

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingMenuReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingMenuRes extends CrowniclesPacket {
	menu!: CookingMenuSnapshot;

	/** The wood burning in a furnace the player finds still lit */
	litWith?: FurnaceWood;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingPinReq extends CrowniclesPacket {
	recipeId!: string;

	/** Whether the player issued the pin from the ignited menu (drives post-pin re-render). */
	fromIgnitedView!: boolean;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingPinRes extends CrowniclesPacket {
	menu!: CookingMenuSnapshot;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingUnpinReq extends CrowniclesPacket {
	/** Whether the player issued the unpin from the ignited menu (drives post-unpin re-render). */
	fromIgnitedView!: boolean;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingUnpinRes extends CrowniclesPacket {
	menu!: CookingMenuSnapshot;
}

// ---- Cooking specialties packets ----

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingSetSpecialtyReq extends CrowniclesPacket {
	/** Rotating station offering the recipe in the menu snapshot that produced this request */
	slotIndex!: number;

	/** Core refuses the request when the station no longer offers this recipe */
	recipeId!: CookingRecipeId;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingSetSpecialtyRes extends CrowniclesPacket {
	error?: CookingSpecialtyError;

	menu!: CookingMenuSnapshot;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportCookingRemoveSpecialtyReq extends CrowniclesPacket {
	recipeId!: CookingRecipeId;

	/** Whether the player issued the removal from the ignited menu (drives post-removal re-render). */
	fromIgnitedView!: boolean;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportCookingRemoveSpecialtyRes extends CrowniclesPacket {
	menu!: CookingMenuSnapshot;
}

// ---- Castle boss archivist packets ----

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportBossPersonalRecordsReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
export class CommandReportBossPersonalRecordsRes extends CrowniclesPacket {
	personalRecords!: PveBossPersonalRecord[];

	maximumTierClassIds!: number[];
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportBossLeaderboardReq extends CrowniclesPacket {
	monsterId!: FinalPveBossId;

	classId!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportBossLeaderboardRes extends CrowniclesPacket {
	monsterId!: FinalPveBossId;

	classId!: number;

	entries!: PveBossLeaderboardEntry[];
}

// Guild domain notary packets

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportGuildDomainPurchaseRes extends CrowniclesPacket {
	cost!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportGuildDomainRelocateRes extends CrowniclesPacket {
	cost!: number;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandReportGuildDomainNotEnoughTreasuryRes extends CrowniclesPacket {
	missingTreasury!: number;
}

// Guild domain interactive packets (async bidirectional)

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportGuildDomainUpgradeReq extends CrowniclesPacket {
	building!: GuildBuilding;

	expectedLevel?: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGuildDomainUpgradeRes extends CrowniclesPacket {
	building!: GuildBuilding;

	newLevel!: number;

	cost!: number;

	newTreasury!: number;

	xpGained!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGuildDomainUpgradeErrorRes extends CrowniclesPacket {
	error!: GuildDomainError;
}

// Guild food shop packets (for buying food from non-domain cities)

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportFoodShopBuyReq extends CrowniclesPacket {
	foodType!: PetFood;

	amount!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportFoodShopBuyRes extends CrowniclesPacket {
	foodType!: PetFood;

	newFoodStock!: number;

	newTreasury!: number;

	amountBought!: number;

	totalCost!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportFoodShopBuyErrorRes extends CrowniclesPacket {
	error!: GuildDomainError;
}

// Guild domain shop treasury deposit packets

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandReportGuildDomainDepositTreasuryReq extends CrowniclesPacket {
	amount!: number;

	expectedGuildId?: number;

	/** When true, the deposit is treated as a refund of a previous treasury withdrawal: no commission is taken. */
	isReimburse?: boolean;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGuildDomainDepositTreasuryRes extends CrowniclesPacket {
	treasuryDeposited!: number;

	newPlayerMoney!: number;

	newTreasury!: number;
}

@sendablePacket(PacketDirection.NONE)
export class CommandReportGuildDomainDepositTreasuryErrorRes extends CrowniclesPacket {
	error!: GuildDomainError;
}
