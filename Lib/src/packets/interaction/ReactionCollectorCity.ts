import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorData,
	ReactionCollectorReaction,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import { PacketLike } from "../CrowniclesPacket";
import { MainItemDetails } from "../../types/MainItemDetails";
import { MaterialQuantity } from "../../types/MaterialQuantity";
import {
	ItemCategory, ItemRarity
} from "../../constants/ItemConstants";
import {
	HomeFeatures, ChestSlotsPerCategory, InventoryCapacity
} from "../../types/HomeFeatures";
import {
	BuildingUpgradeEligibilityMap, DepositTierAffordability
} from "../../types/GuildDomainEligibility";
import { MaterialRarity } from "../../types/MaterialRarity";
import { ItemSlot } from "../../types/ItemSlot";
import { PlantId } from "../../constants/PlantConstants";
import {
	PlantStorageEntry, PlayerPlantSlotEntry
} from "../../types/PlantStorageEntry";
import { OwnedPet } from "../../types/OwnedPet";
import { OwnedApartmentSummary } from "../../types/ApartmentLocation";
import { GardenAccessMode } from "../../types/GardenAccessMode";
import { GardenConstants } from "../../constants/GardenConstants";
import { CityService } from "../../constants/CityServiceConstants";
import { ScrapDealerData } from "../../types/ScrapDealerData";
import { DisenchantableItem } from "../../types/DisenchantableItem";
import { EnchantmentCost } from "../../types/ItemEnchantment";
import { EnchantmentTransferSource } from "../../types/EnchantmentTransfer";
import { MapLocationType } from "../../constants/MapLocationConstants";
import { AffectionSheet } from "../../types/AffectionSheet";
import { AffectionRefusal } from "../../types/AlterationTypes";
import { Millisecond } from "../../utils/TimeUtils";

/**
 * Mernil's next stop: the city where he will be tomorrow and the enchantment he will offer there
 */
export type EnchanterTomorrowData = {
	cityMapLocationId: number;
	cityMapTypeId: MapLocationType;
	enchantmentId: string;
	enchantmentType: string;
};

export class ReactionCollectorCityData extends ReactionCollectorData {
	mapTypeId!: string;

	mapLocationId!: number;

	availableServices!: CityService[];

	/**
	 * If set, the Discord side should auto-navigate to this menu after rendering.
	 * Used to keep the player in the chest menu after a deposit/withdraw action.
	 */
	initialMenu?: string;

	/**
	 * Standalone mode used by the /garden command.
	 * When true:
	 * - Lib emits only the garden home reactions plus a single "close" (refuse) reaction.
	 * - Discord MainMenu renders a minimal close-only screen.
	 * The collector reuses the city payload schema but is conceptually a garden-only window.
	 */
	gardenOnly?: boolean;

	/**
	 * Points the player is guaranteed to receive when leaving the city, the random bonus being drawn on exit
	 */
	minimumCityStayScore?: number;

	/**
	 * The sheet of the affection of the player, shown at the head of the city and in « Se soigner »
	 */
	affectionSheet?: AffectionSheet;

	doctorPrice?: number;

	/**
	 * The affection refusing the purchases at the notary, and why. Paying a debt or claiming a rent stay possible
	 */
	notaryPurchaseRefusal?: {
		affectionId: string;
		refusal: AffectionRefusal;
	};

	/**
	 * A tired player during the cooldown of the beds only catches up this many minutes of sleep in a bed (inn room,
	 * home or apartment), instead of a night
	 */
	catchUpSleepMinutes?: number;

	nextBedAvailableAt?: Millisecond;

	nextMealAvailableAt?: Millisecond;

	homeBedHealthGain?: number;

	inns?: {
		innId: string;
		meals: {
			mealId: string;
			price: number;
			energy: number;
		}[];
		rooms: {
			roomId: string;
			price: number;

			// The reaction uses the room's full power, not the gain previewed at menu creation.
			health: number;
			healthGain?: number;
		}[];
	}[];

	shops?: {
		shopId: string;
		isEmpty?: boolean;
	}[];

	energy!: {
		current: number;
		max: number;
	};

	health!: {
		current: number;
		max: number;
	};

	enchanter?: {
		enchantableItems: {
			slot: number;
			category: ItemCategory;
			details: MainItemDetails;
		}[];
		isInventoryEmpty: boolean; // If true, the inventory is empty, and we can't enchant anything. It is used to display the right message.
		disenchantableItems: DisenchantableItem[]; // Enchanted equipment the enchanter removes the enchantment from for free.
		unenchantedItemsInOtherSlotCount: number; // Number of unenchanted items the player has in the wrong slot for today's enchantment (used for plural rendering in stories).
		enchantmentId: string;
		enchantmentType: string;
		enchantmentSlot: ItemCategory; // The slot (WEAPON or ARMOR) that today's enchantment can be applied to.
		tomorrow?: EnchanterTomorrowData;
		enchantmentCost: EnchantmentCost;
		mageReduction: boolean;

		playerMoney: number;

		playerGems: number;
	};

	home!: {
		owned?: {
			level: number;
			cooking: {
				level: number;
			};

			/** True when this `owned` entry describes a remote apartment (logis), not the player's main home. */
			isApartment?: boolean;
			features: HomeFeatures;
			upgradeStation?: {
				upgradeableItems: {
					slot: number;
					category: ItemCategory;
					details: MainItemDetails;
					nextLevel: number;
					requiredMaterials: (MaterialQuantity & {
						playerQuantity: number;
					})[];
					canUpgrade: boolean;
				}[];
				maxUpgradeableRarity: ItemRarity;
			};
			chest?: {
				chestItems: ItemSlot[];
				depositableItems: ItemSlot[];
				slotsPerCategory: ChestSlotsPerCategory;

				/** Regular slots include equipment. Only a remedy can use the separate pocket. */
				inventoryCapacity: InventoryCapacity;

				/** Plant storage in the chest (quantities per plant type) */
				plantStorage?: PlantStorageEntry[];

				/** Player's carried plant slots */
				playerPlantSlots?: PlayerPlantSlotEntry[];

				/** Maximum capacity per plant type (homeLevel * 1) */
				plantMaxCapacity?: number;
			};

			garden?: {

				/** Garden plot status */
				plots: {
					slot: number;
					plantId: PlantId | 0;
					growthProgress: number;
					isReady: boolean;

					/** Unix timestamp (seconds) at which the plant will be ready, 0 if no plant or already ready */
					readyAtTimestamp: number;
				}[];

				/** Plant storage (chest) quantities per plant type */
				plantStorage: PlantStorageEntry[];

				/** Whether the player has a seed to plant */
				hasSeed: boolean;

				/** The seed plant type the player is carrying (0 if none) */
				seedPlantId: PlantId | 0;

				/** Total garden plots available */
				totalPlots: number;

				/** Garden access level — full UI, harvest-only when accessing remotely with talisman, or view-only when out of action */
				accessMode: GardenAccessMode;

				/** Watering state: unix-ms when watering becomes available again (null = available now) */
				wateringAvailableAt: number | null;

				/**
				 * Pre-computed action eligibility. Discord uses these booleans
				 * directly to enable/disable buttons — domain rules
				 * (read-only mode, seed presence, free plots, water cooldown,
				 * compost stock) live in Core only.
				 */
				eligibility: {
					canHarvest: boolean;
					canPlantSeed: boolean;
					canWaterGarden: boolean;
					canCompost: boolean;
				};
			};
		};
		manage?: {
			newPrice?: number;
			upgrade?: {
				price: number;
				oldFeatures: HomeFeatures;
				newFeatures: HomeFeatures;
			};
			movePrice?: number;
			currentMoney: number;

			/** Core-authoritative eligibility: player can buy a new home (newPrice set and affordable) */
			canBuy?: boolean;

			/** Core-authoritative eligibility: player can upgrade their home (upgrade set and affordable) */
			canUpgrade?: boolean;

			/** Core-authoritative eligibility: player can move their home (movePrice set and affordable) */
			canMove?: boolean;

			/** When no actions are available, the required player level for the next home upgrade */
			requiredPlayerLevelForUpgrade?: number;

			/** Whether the home is at max level */
			isMaxLevel?: boolean;
		};
	};

	/**
	 * Blacksmith data - available in most cities
	 * Allows upgrading items to level 4 and transferring enchantments
	 */
	blacksmith?: {

		/** Items that can be upgraded at the blacksmith */
		upgradeableItems: {
			slot: number;
			category: ItemCategory;
			details: MainItemDetails;
			nextLevel: number;

			/** Gold cost for the upgrade */
			upgradeCost: number;

			/** Materials required for the upgrade */
			requiredMaterials: {
				materialId: number;
				rarity: MaterialRarity;
				quantity: number;
				playerQuantity: number;
			}[];

			/** Total cost to buy missing materials from the blacksmith */
			missingMaterialsCost: number;

			/** Whether the player has all required materials */
			hasAllMaterials: boolean;

			/** Core-authoritative eligibility: player can directly upgrade (has materials and gold) */
			canUpgrade: boolean;

			/** Core-authoritative eligibility: player can buy missing materials and upgrade (gold covers both) */
			canBuyAndUpgrade: boolean;
		}[];

		/** Enchanted equipment whose enchantment can be moved onto another equipment of the same category */
		enchantmentTransfers: EnchantmentTransferSource[];

		/** Current player money for UI display */
		playerMoney: number;
	};

	scrapDealer?: ScrapDealerData;

	/**
	 * Royal Blacksmith data — only present at the royal castle.
	 * Drives the special level-5-only upgrade NPC: see RoyalBlacksmithConstants.
	 *
	 * `status` is computed by Core based on player level and inventory state
	 * so Discord can pick the right narrative menu without re-implementing
	 * the eligibility rules.
	 */
	royalBlacksmith?: {

		/**
		 * - `not_worthy`: player level < MIN_PLAYER_LEVEL
		 * - `items_too_low`: player has no item upgradable to level 5 (no L4 weapon/armor, and not all-L5 either)
		 * - `all_maxed`: every weapon/armor the player holds is already at level 5
		 * - `ready`: at least one item can be upgraded; `upgradeableItems` is non-empty
		 */
		status: "not_worthy" | "items_too_low" | "all_maxed" | "ready";

		/** Player level snapshot — used for the "not worthy" RP message. */
		playerLevel: number;

		/** Items currently at level 4 that the Royal Blacksmith can push to level 5. */
		upgradeableItems: {
			slot: number;
			category: ItemCategory;
			details: MainItemDetails;

			/** Gold cost (formula same as standard blacksmith for target level 5). */
			upgradeCost: number;

			/** Extra gem cost (RoyalBlacksmithConstants.GEM_COST_PER_RARITY[itemRarity]). */
			gemCost: number;

			/** Rarity of the item — used to apply the easter-egg "mocking badge" rule. */
			itemRarity: number;

			/** Materials required (same shape as the standard blacksmith). */
			requiredMaterials: {
				materialId: number;
				rarity: MaterialRarity;
				quantity: number;
				playerQuantity: number;
			}[];

			/** Total cost to buy missing materials from the Royal Blacksmith. */
			missingMaterialsCost: number;

			/** Whether the player has all required materials. */
			hasAllMaterials: boolean;

			/** Player can upgrade directly (materials + gold + gems all covered). */
			canUpgrade: boolean;

			/** Player can buy missing materials and upgrade (gold covers both, plus gems). */
			canBuyAndUpgrade: boolean;
		}[];

		/** Player money snapshot for UI display. */
		playerMoney: number;

		/** Player gems snapshot for UI display. */
		playerGems: number;

		/** Crystals of the veil talisman to set, offered whatever the status during this step of its quest only. */
		veilSetting?: {
			price: number;
			canAfford: boolean;
		};
	};

	/**
	 * Guild domain data - shown when the guild has its domain in this city
	 */
	guildDomain?: {

		/** Whether the player's guild has its domain in this city */
		isInCity: boolean;

		/** Guild name */
		guildName: string;

		/** Building levels */
		shopLevel: number;
		shelterLevel: number;
		pantryLevel: number;
		trainingGroundLevel: number;

		/** Guild level (for upgrade requirements) */
		guildLevel: number;

		/** Treasury balance */
		treasury: number;

		/** Player money */
		playerMoney: number;

		/** Whether the player is the guild chief */
		isChief: boolean;

		/** Whether the player is the guild elder */
		isElder: boolean;

		/** Food storage */
		food: {
			common: number;
			carnivorous: number;
			herbivorous: number;
			ultimate: number;
		};

		/** Food caps based on pantry level */
		foodCaps: readonly number[];

		/** Max quantity of each food the guild can currently buy from its treasury (clamped by remaining cap and unit price). */
		maxBuyableFood: readonly number[];

		/** Pets currently in the guild shelter */
		shelterPets: OwnedPet[];

		/** Maximum number of pets the shelter can hold */
		shelterMaxCount: number;

		/**
		 * Per-building upgrade eligibility computed by Core.
		 * `null` means the building is already at max level.
		 * `canAfford` = treasury covers the upgrade cost.
		 * `meetsLevel` = guild level satisfies the required level.
		 */
		canUpgradeBuildings: BuildingUpgradeEligibilityMap;

		/** Whether the player can afford each treasury deposit tier (computed by Core). */
		canDeposit: DepositTierAffordability;
	};

	/**
	 * Guild food shop - shown when the player has a guild with a shop but is NOT in the domain city
	 */
	guildFoodShop?: {

		/** Guild name */
		guildName: string;

		/** Food storage */
		food: {
			common: number;
			carnivorous: number;
			herbivorous: number;
			ultimate: number;
		};

		/** Food caps based on pantry level */
		foodCaps: readonly number[];

		/** Max quantity of each food the guild can currently buy from its treasury (clamped by remaining cap and unit price). */
		maxBuyableFood: readonly number[];

		/** Player money */
		playerMoney: number;

		/** Guild treasury balance (used to fund purchases) */
		treasury: number;
	};

	/**
	 * Guild domain notary options - shown when the player is a guild chief
	 */
	guildDomainNotary?: {

		/** Whether the guild already has a domain */
		hasDomain: boolean;

		/** Cost to purchase (first time) or relocate */
		cost: number;

		/** Guild treasury balance */
		treasury: number;

		/** Whether the player is the guild chief */
		isChief: boolean;

		/** Core-authoritative eligibility: guild treasury covers the cost */
		canAfford: boolean;
	};

	/**
	 * Apartment notary options - shown in every city.
	 * Lets the player buy a new apartment here and/or claim rent
	 * from apartments they own in other cities.
	 */
	apartmentNotary!: {

		/**
		 * Apartment for sale in this city. Absent if player already owns one here, or city has no apartmentPrice.
		 * Discriminated by `canAfford`: when `false`, `missingMoney` is required.
		 */
		forSale?:
			| {
				price: number; canAfford: true;
			}
			| {
				price: number; canAfford: false; missingMoney: number;
			};

		/** Apartments owned by the player, with their current accumulated rent. */
		ownedApartments: OwnedApartmentSummary[];
	};

	/**
	 * Debt the player owes at the notary since a death, present while it is not repaid: their money is frozen until then.
	 * The notary of every city takes the repayment, in one or several times
	 */
	notaryDebt?: {
		debt: number;

		// Money the player carries, the most they can repay now
		money: number;
	};
}

export type NotaryDebtData = NonNullable<ReactionCollectorCityData["notaryDebt"]>;

export function getNotaryRepayment({
	debt, money
}: NotaryDebtData): number {
	return Math.min(debt, money);
}

export type EnchanterCityData = NonNullable<ReactionCollectorCityData["enchanter"]>;

export type UpgradeStationData = NonNullable<NonNullable<ReactionCollectorCityData["home"]["owned"]>["upgradeStation"]>;

export type UpgradeStationItem = UpgradeStationData["upgradeableItems"][number];

export class ReactionCollectorExitCityReaction extends ReactionCollectorReaction {}

export class ReactionCollectorInnMealReaction extends ReactionCollectorReaction {
	innId!: string;

	meal!: {
		mealId: string;
		price: number;
		energy: number;
	};
}

export class ReactionCollectorInnRoomReaction extends ReactionCollectorReaction {
	innId!: string;

	room!: {
		roomId: string;
		price: number;
		health: number;
	};
}

export class ReactionCollectorEnchantReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;
}

/** Reaction for removing an enchantment for free at the enchanter */
export class ReactionCollectorEnchanterDisenchantReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;
}

export class ReactionCollectorCityShopReaction extends ReactionCollectorReaction {
	shopId!: string;
}

export class ReactionCollectorCityBuyHomeReaction extends ReactionCollectorReaction {}

export class ReactionCollectorCityUpgradeHomeReaction extends ReactionCollectorReaction {}

export class ReactionCollectorCityMoveHomeReaction extends ReactionCollectorReaction {}

export class ReactionCollectorHomeMenuReaction extends ReactionCollectorReaction {}

export class ReactionCollectorHomeBedReaction extends ReactionCollectorReaction {}

/** Leaving the chest after moving equipment: the city is rebuilt so every service lists the current inventory */
export class ReactionCollectorHomeChestCloseReaction extends ReactionCollectorReaction {}

export class ReactionCollectorUpgradeItemReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;
}

/** Reaction for opening the blacksmith menu */
export class ReactionCollectorBlacksmithMenuReaction extends ReactionCollectorReaction {}

/** Reaction for upgrading an item at the blacksmith */
export class ReactionCollectorBlacksmithUpgradeReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;

	/** Whether to buy missing materials before upgrading */
	buyMaterials!: boolean;
}

/** Reaction for moving the enchantment of an equipment onto another equipment of the same category at the blacksmith */
export class ReactionCollectorBlacksmithEnchantmentTransferReaction extends ReactionCollectorReaction {
	itemCategory!: ItemCategory;

	sourceSlot!: number;

	targetSlot!: number;
}

export class ReactionCollectorScrapDealerMenuReaction extends ReactionCollectorReaction {}

export class ReactionCollectorScrapDealerRecycleReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;

	itemId!: number;
}

/** Reaction for opening the Royal Blacksmith menu at the royal castle */
export class ReactionCollectorRoyalBlacksmithMenuReaction extends ReactionCollectorReaction {}

/** Reaction for upgrading an item to level 5 at the Royal Blacksmith */
export class ReactionCollectorRoyalBlacksmithUpgradeReaction extends ReactionCollectorReaction {
	slot!: number;

	itemCategory!: ItemCategory;

	/** Whether to buy missing materials before upgrading */
	buyMaterials!: boolean;
}

/** Reaction for having the crystals of the veil talisman set by the Royal Blacksmith */
export class ReactionCollectorRoyalBlacksmithVeilSettingReaction extends ReactionCollectorReaction {}

/** Reaction for harvesting all ready plants from the garden */
export class ReactionCollectorGardenHarvestReaction extends ReactionCollectorReaction {}

/** Reaction for watering the garden (advance growth of all growing plants) */
export class ReactionCollectorGardenWaterReaction extends ReactionCollectorReaction {}

/**
 * Reaction for manually composting plants from the home plant storage.
 * Consumes `quantity` plants of `plantId` and gives one random material per plant.
 * Only emitted when the player is physically at home (`accessMode === FULL`).
 */
export class ReactionCollectorGardenCompostReaction extends ReactionCollectorReaction {
	plantId!: PlantId;

	quantity!: number;
}

/** Reaction for opening the guild domain menu (player is in the domain's city) */
export class ReactionCollectorGuildDomainMenuReaction extends ReactionCollectorReaction {}

/** Reaction for purchasing or relocating the guild domain via the notary */
export class ReactionCollectorGuildDomainNotaryReaction extends ReactionCollectorReaction {}

/** Reaction for purchasing an apartment in the current city */
export class ReactionCollectorApartmentBuyReaction extends ReactionCollectorReaction {}

/** Reaction for claiming the accumulated rent of a specific apartment */
export class ReactionCollectorApartmentClaimRentReaction extends ReactionCollectorReaction {
	apartmentId!: number;
}

/** Reaction for repaying the debt owed at the notary with the money carried, as much as it covers */
export class ReactionCollectorNotaryRepayDebtReaction extends ReactionCollectorReaction {}

export class ReactionCollectorDoctorReaction extends ReactionCollectorReaction {}

type ForgeUpgradeReaction = ReactionCollectorBlacksmithUpgradeReaction | ReactionCollectorRoyalBlacksmithUpgradeReaction;

type ForgeItem = Pick<NonNullable<ReactionCollectorCityData["blacksmith"]>["upgradeableItems"][number], "slot" | "category">;

/**
 * Union type for all city reactions
 */
type CityReaction =
	| ReactionCollectorExitCityReaction
	| ReactionCollectorDoctorReaction
	| ReactionCollectorRefuseReaction
	| ReactionCollectorInnMealReaction
	| ReactionCollectorInnRoomReaction
	| ReactionCollectorEnchantReaction
	| ReactionCollectorEnchanterDisenchantReaction
	| ReactionCollectorCityShopReaction
	| ReactionCollectorCityBuyHomeReaction
	| ReactionCollectorCityUpgradeHomeReaction
	| ReactionCollectorCityMoveHomeReaction
	| ReactionCollectorHomeMenuReaction
	| ReactionCollectorHomeChestCloseReaction
	| ReactionCollectorUpgradeItemReaction
	| ReactionCollectorBlacksmithMenuReaction
	| ReactionCollectorBlacksmithUpgradeReaction
	| ReactionCollectorBlacksmithEnchantmentTransferReaction
	| ReactionCollectorScrapDealerMenuReaction
	| ReactionCollectorScrapDealerRecycleReaction
	| ReactionCollectorRoyalBlacksmithMenuReaction
	| ReactionCollectorRoyalBlacksmithUpgradeReaction
	| ReactionCollectorRoyalBlacksmithVeilSettingReaction
	| ReactionCollectorGardenHarvestReaction
	| ReactionCollectorGardenWaterReaction
	| ReactionCollectorGardenCompostReaction
	| ReactionCollectorGuildDomainMenuReaction
	| ReactionCollectorGuildDomainNotaryReaction
	| ReactionCollectorApartmentBuyReaction
	| ReactionCollectorApartmentClaimRentReaction
	| ReactionCollectorNotaryRepayDebtReaction;

/**
 * Packet type for the city reaction collector
 */
export type ReactionCollectorCityPacket = ReactionCollectorCreationPacket<
	ReactionCollectorCityData,
	CityReaction
>;

export class ReactionCollectorCity extends ReactionCollector {
	private readonly data!: ReactionCollectorCityData;

	constructor(data: ReactionCollectorCityData) {
		super();
		this.data = data;
	}

	private buildInnReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.inns) {
			return [];
		}
		const mealsReactions = this.data.inns.flatMap(inn =>
			inn.meals.map(meal =>
				this.buildReaction(ReactionCollectorInnMealReaction, {
					innId: inn.innId,
					meal
				})));

		const roomsReactions = this.data.inns.flatMap(inn =>
			inn.rooms.map(room =>
				this.buildReaction(ReactionCollectorInnRoomReaction, {
					innId: inn.innId,
					room
				})));

		return [
			...mealsReactions,
			...roomsReactions
		];
	}

	private buildEnchanterReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.enchanter) {
			return [];
		}
		return [
			...this.data.enchanter.enchantableItems.map(item =>
				this.buildReaction(ReactionCollectorEnchantReaction, {
					slot: item.slot,
					itemCategory: item.category
				})),
			...this.data.enchanter.disenchantableItems.map(item =>
				this.buildReaction(ReactionCollectorEnchanterDisenchantReaction, {
					slot: item.slot,
					itemCategory: item.category
				}))
		];
	}

	private buildShopReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.shops) {
			return [];
		}
		return this.data.shops
			.filter(shop => !shop.isEmpty)
			.map(shop =>
				this.buildReaction(ReactionCollectorCityShopReaction, {
					shopId: shop.shopId
				}));
	}

	private buildHomeManageReaction(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		const manage = this.data.home.manage;
		if (!manage) {
			return [];
		}
		if (manage.newPrice) {
			return [this.buildReaction(ReactionCollectorCityBuyHomeReaction, {})];
		}
		if (manage.upgrade) {
			return [this.buildReaction(ReactionCollectorCityUpgradeHomeReaction, {})];
		}
		if (manage.movePrice) {
			return [this.buildReaction(ReactionCollectorCityMoveHomeReaction, {})];
		}
		return [];
	}

	private buildHomeFeatureReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.home.owned) {
			return [];
		}
		const homeMenuReaction = this.buildReaction(ReactionCollectorHomeMenuReaction, {});

		// Bed regen is suppressed when the garden is only looked at (remote or out of action): the bed is not at hand.
		const gardenAccessMode = this.data.home.owned.garden?.accessMode;
		const isRemoteGardenView = gardenAccessMode !== undefined && gardenAccessMode !== GardenAccessMode.FULL;
		const homeBedReactions = isRemoteGardenView
			? []
			: [this.buildReaction(ReactionCollectorHomeBedReaction, {})];
		const upgradeItemReactions = this.data.home.owned.upgradeStation?.upgradeableItems.map(item =>
			this.buildReaction(ReactionCollectorUpgradeItemReaction, {
				slot: item.slot,
				itemCategory: item.category
			})) ?? [];

		const gardenReactions = this.buildGardenReactions();
		const chestCloseReactions = this.data.home.owned.chest
			? [this.buildReaction(ReactionCollectorHomeChestCloseReaction, {})]
			: [];

		return [
			homeMenuReaction,
			...homeBedReactions,
			...upgradeItemReactions,
			...gardenReactions,
			...chestCloseReactions
		];
	}

	private buildGardenReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		const garden = this.data.home.owned?.garden;
		if (!garden) {
			return [];
		}
		const reactions: {
			type: string; data: ReactionCollectorReaction;
		}[] = [];

		// Harvest reaction (available if the garden exists, unless the player can only look at it)
		if (garden.accessMode !== GardenAccessMode.VIEW_ONLY) {
			reactions.push(this.buildReaction(ReactionCollectorGardenHarvestReaction, {}));
		}

		// Water reaction only when the player is physically in their home (full access)
		if (garden.accessMode === GardenAccessMode.FULL) {
			reactions.push(this.buildReaction(ReactionCollectorGardenWaterReaction, {}));
		}

		/*
		 * Manual compost reactions: only when the player is physically home and has plants in storage.
		 * Emit one reaction per (plantId, quantity ∈ COMPOST_QUANTITIES with quantity ≤ stored quantity)
		 * so the Discord side can pick the right index without re-validating storage state.
		 */
		if (garden.accessMode === GardenAccessMode.FULL) {
			for (const entry of garden.plantStorage) {
				if (entry.quantity <= 0) {
					continue;
				}
				for (const quantity of GardenConstants.COMPOST_QUANTITIES) {
					if (entry.quantity >= quantity) {
						reactions.push(this.buildReaction(ReactionCollectorGardenCompostReaction, {
							plantId: entry.plantId,
							quantity
						}));
					}
				}
			}
		}
		return reactions;
	}

	/**
	 * Each item upgradeable at a forge can be upgraded with the materials of the player, or by buying the missing ones
	 */
	private buildForgeUpgradeReactions(UpgradeReaction: PacketLike<ForgeUpgradeReaction>, items: ForgeItem[]): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		return items.flatMap(item => [false, true].map(buyMaterials =>
			this.buildReaction(UpgradeReaction, {
				slot: item.slot,
				itemCategory: item.category,
				buyMaterials
			})));
	}

	private buildBlacksmithReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.blacksmith) {
			return [];
		}

		const transferReactions = this.data.blacksmith.enchantmentTransfers.flatMap(source =>
			source.targets.map(target =>
				this.buildReaction(ReactionCollectorBlacksmithEnchantmentTransferReaction, {
					itemCategory: source.category,
					sourceSlot: source.slot,
					targetSlot: target.slot
				})));

		return [
			this.buildReaction(ReactionCollectorBlacksmithMenuReaction, {}),
			...this.buildForgeUpgradeReactions(ReactionCollectorBlacksmithUpgradeReaction, this.data.blacksmith.upgradeableItems),
			...transferReactions
		];
	}

	private buildScrapDealerReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.scrapDealer) {
			return [];
		}

		return [
			this.buildReaction(ReactionCollectorScrapDealerMenuReaction, {}),
			...this.data.scrapDealer.recyclableItems.map(item =>
				this.buildReaction(ReactionCollectorScrapDealerRecycleReaction, {
					slot: item.slot,
					itemCategory: item.category,
					itemId: item.itemId
				}))
		];
	}

	private buildGuildDomainReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		const reactions: {
			type: string; data: ReactionCollectorReaction;
		}[] = [];

		if (this.data.guildDomain?.isInCity) {
			reactions.push(this.buildReaction(ReactionCollectorGuildDomainMenuReaction, {}));
		}

		if (this.data.guildDomainNotary?.isChief) {
			reactions.push(this.buildReaction(ReactionCollectorGuildDomainNotaryReaction, {}));
		}

		return reactions;
	}

	private buildRoyalBlacksmithReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		if (!this.data.royalBlacksmith) {
			return [];
		}

		const veilSettingReactions = this.data.royalBlacksmith.veilSetting
			? [this.buildReaction(ReactionCollectorRoyalBlacksmithVeilSettingReaction, {})]
			: [];

		return [
			this.buildReaction(ReactionCollectorRoyalBlacksmithMenuReaction, {}),
			...this.buildForgeUpgradeReactions(ReactionCollectorRoyalBlacksmithUpgradeReaction, this.data.royalBlacksmith.upgradeableItems),
			...veilSettingReactions
		];
	}

	private buildApartmentNotaryReactions(): {
		type: string; data: ReactionCollectorReaction;
	}[] {
		const notary = this.data.apartmentNotary;
		const reactions: {
			type: string; data: ReactionCollectorReaction;
		}[] = [];

		if (notary.forSale) {
			reactions.push(this.buildReaction(ReactionCollectorApartmentBuyReaction, {}));
		}

		for (const owned of notary.ownedApartments) {
			reactions.push(this.buildReaction(ReactionCollectorApartmentClaimRentReaction, {
				apartmentId: owned.apartmentId
			}));
		}

		if (this.data.notaryDebt) {
			reactions.push(this.buildReaction(ReactionCollectorNotaryRepayDebtReaction, {}));
		}

		return reactions;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorCityPacket {
		const reactions = this.data.gardenOnly
			? [
				this.buildReaction(ReactionCollectorRefuseReaction, {}),
				...this.buildHomeFeatureReactions()
			]
			: [
				this.buildReaction(ReactionCollectorExitCityReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {}),
				...this.data.doctorPrice && !this.data.notaryDebt ? [this.buildReaction(ReactionCollectorDoctorReaction, {})] : [],
				...this.buildInnReactions(),
				...this.buildEnchanterReactions(),
				...this.buildShopReactions(),
				...this.buildHomeManageReaction(),
				...this.buildHomeFeatureReactions(),
				...this.buildBlacksmithReactions(),
				...this.buildScrapDealerReactions(),
				...this.buildRoyalBlacksmithReactions(),
				...this.buildGuildDomainReactions(),
				...this.buildApartmentNotaryReactions()
			];
		return {
			id,
			endTime,
			reactions,
			data: this.buildData(ReactionCollectorCityData, {
				...this.data
			})
		};
	}
}
