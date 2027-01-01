import {
	DataTypes, Model, Sequelize
} from "sequelize";
import { PlayerActiveObjects } from "./PlayerActiveObjects";
import { ItemCategory } from "../../../../../../Lib/src/constants/ItemConstants";
import { GenericItem } from "../../../../data/GenericItem";
import {
	Armor, ArmorDataController
} from "../../../../data/Armor";
import {
	Weapon, WeaponDataController
} from "../../../../data/Weapon";
import {
	Potion, PotionDataController
} from "../../../../data/Potion";
import {
	ObjectItem, ObjectItemDataController
} from "../../../../data/ObjectItem";
import Player from "./Player";

// skipcq: JS-C1003 - moment does not expose itself as an ES Module.
import moment from "moment";
import { InventoryConstants } from "../../../../../../Lib/src/constants/InventoryConstants";
import { ItemWithDetails } from "../../../../../../Lib/src/types/ItemWithDetails";
import { MainItemDetails } from "../../../../../../Lib/src/types/MainItemDetails";
import { ItemEnchantment } from "../../../../../../Lib/src/types/ItemEnchantment";
import { toItemWithDetails } from "../../../utils/ItemUtils";
import { splitInventorySlots } from "../../../utils/ItemSlotUtils";

type DepositCandidate = {
	slot: InventorySlot;
	freeSlot: number;
};

export class InventorySlot extends Model {
	declare readonly playerId: number;

	declare slot: number;

	declare itemCategory: number;

	declare itemId: number;

	declare itemLevel: number;

	declare itemEnchantmentId: string | null;

	declare remainingPotionUsages: number | null;

	declare updatedAt: Date;

	declare createdAt: Date;


	getItem(): GenericItem | null {
		switch (this.itemCategory) {
			case ItemCategory.WEAPON:
				return WeaponDataController.instance.getById(this.itemId) ?? null;
			case ItemCategory.ARMOR:
				return ArmorDataController.instance.getById(this.itemId) ?? null;
			case ItemCategory.POTION:
				return PotionDataController.instance.getById(this.itemId) ?? null;
			case ItemCategory.OBJECT:
				return ObjectItemDataController.instance.getById(this.itemId) ?? null;
			default:
				return null;
		}
	}

	isEquipped(): boolean {
		return this.slot === 0;
	}

	isWeapon(): boolean {
		return this.itemCategory === ItemCategory.WEAPON;
	}

	isArmor(): boolean {
		return this.itemCategory === ItemCategory.ARMOR;
	}

	isWeaponOrArmor(): boolean {
		return this.isWeapon() || this.isArmor();
	}

	/**
	 * Check if this slot contains a valid primary equipment (weapon or armor with a valid item)
	 */
	isPrimaryEquipment(): boolean {
		return this.isWeaponOrArmor() && this.itemId !== 0;
	}

	isPotion(): boolean {
		return this.itemCategory === ItemCategory.POTION;
	}

	isObject(): boolean {
		return this.itemCategory === ItemCategory.OBJECT;
	}

	itemWithDetails(player: Player): ItemWithDetails {
		return this.itemWithDetailsAtLevel(player, this.itemLevel);
	}

	/**
	 * The item as it would be at another level, computed like the one the player holds
	 */
	itemWithDetailsAtLevel(player: Player, itemLevel: number): ItemWithDetails {
		return toItemWithDetails(player, this.getItem()!, itemLevel, this.itemEnchantmentId, this.remainingPotionUsages);
	}

	/**
	 * Whether this slot holds an unenchanted equipment of the category the enchantment is made for
	 */
	canReceiveEnchantment(enchantment: ItemEnchantment): boolean {
		return this.isPrimaryEquipment()
			&& !this.itemEnchantmentId
			&& this.itemCategory === enchantment.kind.slot;
	}

	/**
	 * Whether this slot still holds the exact equipment described by a menu built earlier
	 */
	holdsItem(details: MainItemDetails): boolean {
		return this.itemId === details.id
			&& this.itemLevel === details.itemLevel
			&& (this.itemEnchantmentId ?? undefined) === details.itemEnchantmentId;
	}
}

export class InventorySlots {
	public static async getOfPlayer(playerId: number, includeRemedyPocket = false): Promise<InventorySlot[]> {
		const slots: InventorySlot[] = await InventorySlot.findAll({
			where: { playerId }
		});
		if (slots.length === 0) {
			return await InventorySlot.bulkCreate(
				[
					{
						playerId,
						itemId: 0,
						slot: 0,
						itemCategory: 0,
						itemLevel: 0,
						itemEnchantmentId: null
					},
					{
						playerId,
						itemId: 0,
						slot: 0,
						itemCategory: 1,
						itemLevel: 0,
						itemEnchantmentId: null
					},
					{
						playerId,
						itemId: 0,
						slot: 0,
						itemCategory: 2,
						itemLevel: 0,
						itemEnchantmentId: null
					},
					{
						playerId,
						itemId: 0,
						slot: 0,
						itemCategory: 3,
						itemLevel: 0,
						itemEnchantmentId: null
					}
				]
			);
		}
		return includeRemedyPocket ? slots : splitInventorySlots(slots).standardSlots;
	}

	static async storeInRemedyPocket(playerId: number, potion: Potion): Promise<boolean> {
		if (!potion.isRemedy()) {
			throw new Error(`Potion ${potion.id} is not a remedy`);
		}
		const [, created] = await InventorySlot.findOrCreate({
			where: {
				playerId,
				itemCategory: ItemCategory.POTION,
				slot: InventoryConstants.REMEDY_POCKET
			},
			defaults: { itemId: potion.id }
		});
		return created;
	}

	/**
	 * Return the main weapon slot of the player or null if the inventory of the player has not been initialized
	 * @param playerId
	 */
	static async getMainWeaponSlot(playerId: number): Promise<InventorySlot | null> {
		return await InventorySlot.findOne({
			where: {
				playerId,
				slot: 0,
				itemCategory: ItemCategory.WEAPON
			}
		});
	}

	/**
	 * Return the main armor slot of the player or null if the inventory of the player has not been initialized
	 * @param playerId
	 */
	static async getMainArmorSlot(playerId: number): Promise<InventorySlot | null> {
		return await InventorySlot.findOne({
			where: {
				playerId,
				slot: 0,
				itemCategory: ItemCategory.ARMOR
			}
		});
	}

	/**
	 * Return the main potion slot of the player or null if the inventory of the player has not been initialized
	 * @param playerId
	 */
	static async getMainPotionSlot(playerId: number): Promise<InventorySlot | null> {
		return await InventorySlot.findOne({
			where: {
				playerId,
				slot: 0,
				itemCategory: ItemCategory.POTION
			}
		});
	}

	/**
	 * Return the main object slot of the player or null if the inventory of the player has not been initialized
	 * @param playerId
	 */
	static async getMainObjectSlot(playerId: number): Promise<InventorySlot | null> {
		return await InventorySlot.findOne({
			where: {
				playerId,
				slot: 0,
				itemCategory: ItemCategory.OBJECT
			}
		});
	}

	/**
	 * Return the current active items a player hold
	 */
	static async getMainSlotsItems(playerId: number): Promise<PlayerActiveObjects> {
		const slots = await this.getOfPlayer(playerId);

		const weaponSlot = slots.find(s => s.itemCategory === ItemCategory.WEAPON && s.isEquipped())!;
		const armorSlot = slots.find(s => s.itemCategory === ItemCategory.ARMOR && s.isEquipped())!;
		const potionSlot = slots.find(s => s.itemCategory === ItemCategory.POTION && s.isEquipped())!;
		const objectSlot = slots.find(s => s.itemCategory === ItemCategory.OBJECT && s.isEquipped())!;

		return {
			weapon: {
				item: weaponSlot.getItem() as Weapon,
				itemLevel: weaponSlot.itemLevel,
				itemEnchantmentId: weaponSlot.itemEnchantmentId
			},
			armor: {
				item: armorSlot.getItem() as Armor,
				itemLevel: armorSlot.itemLevel,
				itemEnchantmentId: armorSlot.itemEnchantmentId
			},
			potion: {
				item: potionSlot.getItem() as Potion
			},
			object: {
				item: objectSlot.getItem() as ObjectItem
			}
		};
	}

	/**
	 * Get the list of all the active objects of the player
	 */
	static async getPlayerActiveObjects(playerId: number): Promise<PlayerActiveObjects> {
		return await this.getMainSlotsItems(playerId);
	}

	/**
	 * Checks if a player have a given item in its inventory
	 * @param playerId
	 * @param itemId
	 * @param category
	 */
	static async hasItem(playerId: number, itemId: number, category: number): Promise<boolean> {
		return await InventorySlot.findOne({
			rejectOnEmpty: false,
			where: {
				playerId,
				itemId,
				itemCategory: category
			}
		}) !== null;
	}

	/**
	 * Count the number of objects of a player that has the given tag
	 * @param playerId
	 * @param tag
	 */
	static async countObjectsOfPlayer(playerId: number, tag: string): Promise<number> {
		const objs = await InventorySlot.findAll({
			where: { playerId }
		});
		let count = 0;
		for (const obj of objs) {
			if (obj.getItem()
				?.tags
				?.includes(tag)) {
				count++;
			}
		}
		return count;
	}

	/**
	 * Switch the 2 given items in the inventory
	 * @param itemToPutInReserve
	 * @param player
	 * @param itemToPutInMain
	 */
	static async switchItemSlots(player: Player, itemToPutInMain: InventorySlot, itemToPutInReserve: InventorySlot): Promise<void> {
		if (itemToPutInReserve.itemId === 0) {
			await InventorySlot.destroy({
				where: {
					playerId: player.id,
					itemCategory: itemToPutInMain.itemCategory,
					slot: itemToPutInMain.slot
				}
			});
		}
		else {
			await InventorySlot.update({
				itemId: itemToPutInReserve.itemId,
				itemLevel: itemToPutInReserve.itemLevel,
				itemEnchantmentId: itemToPutInReserve.itemEnchantmentId
			}, {
				where: {
					playerId: player.id,
					itemCategory: itemToPutInMain.itemCategory,
					slot: itemToPutInMain.slot
				}
			});
		}
		await InventorySlot.update({
			itemId: itemToPutInMain.itemId,
			itemLevel: itemToPutInMain.itemLevel,
			itemEnchantmentId: itemToPutInMain.itemEnchantmentId
		}, {
			where: {
				playerId: player.id,
				itemCategory: itemToPutInReserve.itemCategory,
				slot: itemToPutInReserve.slot
			}
		});
	}

	static async deposeItem(player: Player, itemToDeposit: DepositCandidate): Promise<void> {
		await InventorySlot.create({
			playerId: player.id,
			itemCategory: itemToDeposit.slot.itemCategory,
			itemId: itemToDeposit.slot.itemId,
			slot: itemToDeposit.freeSlot
		});
		await InventorySlot.update({
			itemId: 0
		}, {
			where: {
				playerId: player.id,
				itemCategory: itemToDeposit.slot.itemCategory,
				slot: InventoryConstants.DEFAULT_SLOT_VALUE
			}
		});
	}

	static slotsToActiveObjects(slots: InventorySlot[]): PlayerActiveObjects {
		const weaponSlot = slots.find(s => s.itemCategory === ItemCategory.WEAPON && s.isEquipped())!;
		const armorSlot = slots.find(s => s.itemCategory === ItemCategory.ARMOR && s.isEquipped())!;
		const potionSlot = slots.find(s => s.itemCategory === ItemCategory.POTION && s.isEquipped())!;
		const objectSlot = slots.find(s => s.itemCategory === ItemCategory.OBJECT && s.isEquipped())!;

		return {
			weapon: {
				item: weaponSlot.getItem() as Weapon,
				itemLevel: weaponSlot.itemLevel,
				itemEnchantmentId: weaponSlot.itemEnchantmentId
			},
			armor: {
				item: armorSlot.getItem() as Armor,
				itemLevel: armorSlot.itemLevel,
				itemEnchantmentId: armorSlot.itemEnchantmentId
			},
			potion: {
				item: potionSlot.getItem() as Potion
			},
			object: {
				item: objectSlot.getItem() as ObjectItem
			}
		};
	}

	/**
	 * Remove a potion from its slot, only while the slot still holds it: the equipped slot gets the default potion back,
	 * a reserve slot is freed
	 * @returns whether the potion was removed
	 */
	static async removePotionIfHeld(playerId: number, slot: number, potionId: number): Promise<boolean> {
		const where = {
			playerId,
			slot,
			itemCategory: ItemCategory.POTION,
			itemId: potionId
		};
		if (slot === InventoryConstants.DEFAULT_SLOT_VALUE) {
			const [updatedRows] = await InventorySlot.update({ itemId: InventoryConstants.POTION_DEFAULT_ID }, { where });
			return updatedRows > 0;
		}
		return await InventorySlot.destroy({ where }) > 0;
	}

	static async getItem(playerId: number, slot: number, category: number): Promise<InventorySlot | null> {
		return await InventorySlot.findOne({
			where: {
				playerId,
				slot,
				itemCategory: category
			}
		});
	}
}

export function initModel(sequelize: Sequelize): void {
	InventorySlot.init({
		playerId: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		slot: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		itemCategory: {
			type: DataTypes.INTEGER,
			primaryKey: true
		},
		itemId: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		itemLevel: {
			type: DataTypes.INTEGER,
			defaultValue: 0
		},
		itemEnchantmentId: {
			type: DataTypes.STRING,
			allowNull: true,
			defaultValue: null
		},
		remainingPotionUsages: {
			type: DataTypes.INTEGER,
			allowNull: true,
			defaultValue: null
		},
		updatedAt: {
			type: DataTypes.DATE,
			defaultValue: moment()
				.format("YYYY-MM-DD HH:mm:ss")
		},
		createdAt: {
			type: DataTypes.DATE,
			defaultValue: moment()
				.format("YYYY-MM-DD HH:mm:ss")
		}
	}, {
		sequelize,
		tableName: "inventory_slots",
		freezeTableName: true
	});

	InventorySlot.beforeSave(instance => {
		instance.updatedAt = moment()
			.toDate();
	});
}

export default InventorySlot;
