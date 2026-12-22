import {
	DataTypes, Model, Sequelize, Transaction
} from "sequelize";
import { PotionDataController } from "../../../../data/Potion";
import { MapCache } from "../../../maps/MapCache";
import { CityDataController } from "../../../../data/City";
import { ItemEnchantment } from "../../../../../../Lib/src/types/ItemEnchantment";
import { KingChallengeConstants } from "../../../../../../Lib/src/constants/KingChallengeConstants";

// skipcq: JS-C1003 - moment does not expose itself as an ES Module.
import moment from "moment";

class SettingClassNumber {
	private readonly name: string;

	private readonly defaultValue: (() => Promise<number>) | (() => number);

	constructor(name: string, defaultValue: (() => Promise<number>) | (() => number)) {
		this.name = name;
		this.defaultValue = defaultValue;
	}

	public async getValue(): Promise<number> {
		let value: number;

		const settingInstance = await Setting.findOne({
			where: { name: this.name }
		});

		if (settingInstance) {
			value = settingInstance.dataNumber ?? await this.defaultValue();
		}
		else {
			value = await this.defaultValue();
			await Setting.create({
				name: this.name,
				dataNumber: value
			});
		}

		return value;
	}

	public async setValue(value: number): Promise<void> {
		await Setting.update({
			dataNumber: value
		}, { where: { name: this.name } });
	}
}

class SettingClassString {
	private readonly name: string;

	private readonly defaultValue: () => Promise<string>;

	constructor(name: string, defaultValue: () => Promise<string>) {
		this.name = name;
		this.defaultValue = defaultValue;
	}

	public getValue(): Promise<string> {
		return this.readValue(false);
	}

	/**
	 * Read the latest committed value and keep it from changing until the current transaction ends,
	 * so it stays consistent with the rows locked by this transaction
	 */
	public getValueUnderShareLock(): Promise<string> {
		return this.readValue(true);
	}

	private async readValue(lockForShare: boolean): Promise<string> {
		let value: string;

		const settingInstance = await Setting.findOne({
			where: { name: this.name },
			...lockForShare ? { lock: Transaction.LOCK.SHARE } : {}
		});

		if (settingInstance) {
			value = settingInstance.dataString ?? await this.defaultValue();
		}
		else {
			value = await this.defaultValue();
			await Setting.create({
				name: this.name,
				dataString: value
			});
		}

		return value;
	}

	public async setValue(value: string): Promise<void> {
		await Setting.update({
			dataString: value
		}, { where: { name: this.name } });
	}
}

export class Setting extends Model {
	declare name: string;

	declare dataString?: string;

	declare dataNumber?: number;

	declare updatedAt: Date;

	declare createdAt: Date;
}

export abstract class Settings {
	public static readonly SHOP_POTION = new SettingClassNumber(
		"shopPotion",
		(): number => PotionDataController.instance.randomShopPotion().id
	);

	public static readonly PVE_ISLAND = new SettingClassNumber(
		"pveIslandLink",
		(): Promise<number> => Promise.resolve(MapCache.randomPveBoatLinkId())
	);

	public static readonly NEXT_WEEKLY_RESET = new SettingClassNumber(
		"nextWeeklyReset",
		(): Promise<number> => Promise.resolve(0)
	);

	public static readonly NEXT_SEASON_RESET = new SettingClassNumber(
		"nextSeasonReset",
		(): Promise<number> => Promise.resolve(0)
	);

	public static readonly NEXT_DAILY_RESET = new SettingClassNumber(
		"nextDailyReset",
		(): Promise<number> => Promise.resolve(0)
	);

	/**
	 * The last year the Christmas bonus was applied (to avoid running it twice in the same year)
	 */
	public static readonly LAST_CHRISTMAS_BONUS_YEAR = new SettingClassNumber(
		"lastChristmasBonusYear",
		(): Promise<number> => Promise.resolve(0)
	);

	/**
	 * Whether the one-time 6.0.0 release gift has already been applied (0 = not applied, 1 = applied)
	 */
	public static readonly RELEASE_GIFT_600_APPLIED = new SettingClassNumber(
		"releaseGift600Applied",
		(): Promise<number> => Promise.resolve(0)
	);

	/**
	 * Weekly scores of the reference rank of the last weeks (comma separated), used to compute the king's challenge ladder
	 */
	public static readonly KING_CHALLENGE_REFERENCE_SCORES = new SettingClassString(
		"kingChallengeReferenceScores",
		(): Promise<string> => Promise.resolve(KingChallengeConstants.DEFAULT_REFERENCE_SCORES.ladder.join(","))
	);

	/**
	 * Best weekly scores of the last weeks (comma separated), used to compute the king's challenge champion tier
	 */
	public static readonly KING_CHALLENGE_CHAMPION_SCORES = new SettingClassString(
		"kingChallengeChampionScores",
		(): Promise<string> => Promise.resolve(KingChallengeConstants.DEFAULT_REFERENCE_SCORES.champion.join(","))
	);

	/**
	 * Fingerprint of the rules granting the cooking recipes of the progression sources and of the island bosses the last time
	 * the players were caught up on them: they are caught up again at the start following a change
	 */
	public static readonly COOKING_RECIPE_ENTITLEMENT_RULES = new SettingClassString(
		"cookingRecipeEntitlementRules",
		(): Promise<string> => Promise.resolve("")
	);

	/**
	 * When the sky calendar started to watch the fireballs, in milliseconds (0 = not started)
	 */
	public static readonly SKY_FIREBALL_WATCH_START = new SettingClassNumber(
		"skyFireballWatchStart",
		(): Promise<number> => Promise.resolve(0)
	);

	/**
	 * Whether the fireballs which fell before the watch started were recorded (0 = not yet, 1 = done)
	 */
	public static readonly SKY_FIREBALL_HISTORY_RECORDED = new SettingClassNumber(
		"skyFireballHistoryRecorded",
		(): Promise<number> => Promise.resolve(0)
	);

	/**
	 * The city where the enchanter is currently located
	 */
	public static readonly ENCHANTER_CITY = new SettingClassString(
		"enchanterCity",
		(): Promise<string> => Promise.resolve("capital")
	);

	/**
	 * The current enchantment offered by the enchanter
	 */
	public static readonly ENCHANTER_ENCHANTMENT_ID = new SettingClassString(
		"enchanterEnchantmentId",
		(): Promise<string> => Promise.resolve("pvpAttack1")
	);

	/**
	 * The city where the enchanter will be located on the next daily reset
	 */
	public static readonly NEXT_ENCHANTER_CITY = new SettingClassString(
		"nextEnchanterCity",
		(): Promise<string> => Promise.resolve(CityDataController.instance.getRandomCity().id)
	);

	/**
	 * The enchantment offered by the enchanter on the next daily reset
	 */
	public static readonly NEXT_ENCHANTER_ENCHANTMENT_ID = new SettingClassString(
		"nextEnchanterEnchantmentId",
		(): Promise<string> => Promise.resolve(ItemEnchantment.getRandomEnchantment().id)
	);
}

export function initModel(sequelize: Sequelize): void {
	Setting.init({
		name: {
			type: DataTypes.STRING,
			primaryKey: true
		},
		dataString: {
			type: DataTypes.STRING,
			allowNull: true
		},
		dataNumber: {
			type: DataTypes.BIGINT,
			allowNull: true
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
		tableName: "settings",
		freezeTableName: true
	});

	Setting.beforeSave(instance => {
		instance.updatedAt = moment()
			.toDate();
	});
}

export default Setting;
