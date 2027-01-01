import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	buildCanUpgradeBuildings, buildGuildDepositOffers, buildGuildDomainSnapshot, buildGuildFoodShopSnapshot
} from "../../../src/core/report/ReportGuildDomainData";
import {
	GuildPet, GuildPets
} from "../../../src/core/database/game/models/GuildPet";
import {
	PetEntities, PetEntity
} from "../../../src/core/database/game/models/PetEntity";
import { Player } from "../../../src/core/database/game/models/Player";
import {
	GuildBuilding, GuildDomainConstants
} from "../../../../Lib/src/constants/GuildDomainConstants";
import {
	buildPlayer, PlayerValues
} from "../database/models/PlayerRowFixture";
import {
	CHIEF_ID, CITY_ID, CITY_MAP_ID, ELDER_ID, GUILD_NAME, linkTo, makeGuild
} from "../commands/guild/GuildFixture";

const {
	FOOD: FOOD_PRICES, SMALL_DEPOSIT, BIG_DEPOSIT, HUGE_DEPOSIT
} = GuildDomainConstants.SHOP_PRICES;
const PLENTY = 10_000_000;

function visitor(values: PlayerValues = {}): Player {
	return buildPlayer({
		insideCity: true,
		mapLinkId: linkTo(CITY_MAP_ID),
		...values
	});
}

function makePet(id: number, nickname: string): PetEntity {
	return Object.assign(Object.create(PetEntity.prototype) as PetEntity, {
		id, nickname, typeId: 1, sex: "f", lovePoints: 0, hungrySince: null
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("buildings a guild can upgrade", () => {
	it("tells the price of the next level, and whether the treasury and the level are enough", () => {
		const [, secondShelter] = GuildDomainConstants.BUILDINGS[GuildBuilding.SHELTER].levels;
		const [firstPantry] = GuildDomainConstants.BUILDINGS[GuildBuilding.PANTRY].levels;

		const upgrades = buildCanUpgradeBuildings(makeGuild({
			treasury: secondShelter.cost, level: secondShelter.guildLevel - 1, shelterLevel: 1
		}));

		expect(upgrades[GuildBuilding.SHELTER]).toEqual({
			cost: secondShelter.cost, requiredGuildLevel: secondShelter.guildLevel, canAfford: true, meetsLevel: false
		});
		expect(upgrades[GuildBuilding.PANTRY]).toEqual({
			cost: firstPantry.cost, requiredGuildLevel: firstPantry.guildLevel, canAfford: false, meetsLevel: true
		});
	});

	it("has nothing to offer once every building is at its last level", () => {
		const { BUILDINGS } = GuildDomainConstants;

		const upgrades = buildCanUpgradeBuildings(makeGuild({
			treasury: PLENTY,
			level: 150,
			shopLevel: BUILDINGS[GuildBuilding.SHOP].maxLevel,
			shelterLevel: BUILDINGS[GuildBuilding.SHELTER].maxLevel,
			pantryLevel: BUILDINGS[GuildBuilding.PANTRY].maxLevel,
			trainingGroundLevel: BUILDINGS[GuildBuilding.TRAINING_GROUND].maxLevel,
			recruitmentOfficeLevel: BUILDINGS[GuildBuilding.RECRUITMENT_OFFICE].maxLevel
		}));

		expect(upgrades).toEqual(Object.fromEntries(Object.values(GuildBuilding).map(building => [building, null])));
	});
});

describe("guild food shop", () => {
	it("limits each food by the room left in the pantry when the treasury is large", () => {
		const [commonCap, herbivorousCap, carnivorousCap, ultimateCap] = GuildDomainConstants.getFoodCaps(1);

		const shop = buildGuildFoodShopSnapshot(visitor({ money: 12 }), makeGuild({
			treasury: PLENTY, pantryLevel: 1, shopLevel: 1, commonFood: 1, herbivorousFood: 2, carnivorousFood: 3, ultimateFood: ultimateCap
		}));

		expect(shop).toMatchObject({
			guildName: GUILD_NAME,
			food: {
				common: 1, herbivorous: 2, carnivorous: 3, ultimate: ultimateCap
			},
			playerMoney: 12,
			treasury: PLENTY,
			canUseShop: true
		});
		expect(shop.maxBuyableFood).toEqual([commonCap - 1, herbivorousCap - 2, carnivorousCap - 3, 0]);
	});

	it("never prices a full purchase above the treasury", () => {
		const treasury = FOOD_PRICES[3] + FOOD_PRICES[0] - 1;

		const shop = buildGuildFoodShopSnapshot(visitor(), makeGuild({ treasury }));

		expect(shop.maxBuyableFood[3]).toBe(1);
		expect(shop.maxFoodCosts[3]).toBe(FOOD_PRICES[3]);
		expect(Math.max(...shop.maxFoodCosts)).toBeLessThanOrEqual(treasury);
	});

	it.each([
		{
			reason: "outside the city", insideCity: false, shopLevel: 1
		},
		{
			reason: "without a shop", insideCity: true, shopLevel: 0
		}
	])("cannot be used $reason", ({
		insideCity, shopLevel
	}) => {
		expect(buildGuildFoodShopSnapshot(visitor({ insideCity }), makeGuild({ shopLevel })).canUseShop).toBe(false);
	});
});

describe("treasury deposit offers", () => {
	it("offers the fixed amounts and all the money of the player, the penalty taken off", () => {
		const money = BIG_DEPOSIT + 1;

		const offers = buildGuildDepositOffers(visitor({ money }));

		expect(offers.map(({
			amount, canAfford
		}) => [amount, canAfford])).toEqual([[SMALL_DEPOSIT, true], [BIG_DEPOSIT, true], [HUGE_DEPOSIT, false], [money, true]]);
		expect(offers[0].treasuryDeposited).toBe(950);
		expect(offers[2].treasuryDeposited).toBe(HUGE_DEPOSIT - GuildDomainConstants.TREASURY_DEPOSIT_PENALTY.MAX);
	});

	it.each([0, SMALL_DEPOSIT])("does not add an empty or duplicate offer for a player with %i coins", money => {
		expect(buildGuildDepositOffers(visitor({ money })).map(({ amount }) => amount)).toEqual([SMALL_DEPOSIT, BIG_DEPOSIT, HUGE_DEPOSIT]);
	});
});

describe("guild domain snapshot", () => {
	const pets = new Map([[1, makePet(1, "Rex")], [3, makePet(3, "Mia")]]);

	beforeEach(() => {
		// The pet 2 is still listed in the shelter while its entity is gone
		vi.spyOn(GuildPets, "getOfGuild").mockResolvedValue([1, 2, 3].map(petEntityId => ({ petEntityId }) as GuildPet));
		vi.spyOn(PetEntities, "getById").mockImplementation(id => Promise.resolve(pets.get(id ?? 0) ?? null));
	});

	it("describes the domain to a player visiting it", async () => {
		const snapshot = await buildGuildDomainSnapshot(visitor({ money: BIG_DEPOSIT }), makeGuild({
			domainCityId: CITY_ID, level: 60, shelterLevel: 2, pantryLevel: 3, trainingGroundLevel: 1, recruitmentOpen: false, recruitmentMinScore: 500
		}));

		expect(snapshot).toMatchObject({
			isInCity: true,
			domainCityId: CITY_ID,
			domainMapLocationId: CITY_MAP_ID,
			guildLevel: 60,
			recruitment: {
				open: false, minScore: 500
			},
			isChief: false,
			isElder: false,
			shelterMaxCount: 10,
			canDeposit: {
				small: true, big: true, huge: false
			},
			dailyFoodProduction: [5, 1, 1, 0],
			dailyLovePoints: 1
		});
	});

	it("leaves out a pet that no longer exists", async () => {
		const { shelterPets } = await buildGuildDomainSnapshot(visitor(), makeGuild());

		expect(shelterPets.map(({
			petEntityId, nickname
		}) => [petEntityId, nickname])).toEqual([[1, "Rex"], [3, "Mia"]]);
	});

	it("has no place on the map before the domain is founded", async () => {
		const snapshot = await buildGuildDomainSnapshot(visitor(), makeGuild());

		expect(snapshot).toMatchObject({
			domainCityId: null, isInCity: false
		});
		expect(snapshot).not.toHaveProperty("domainMapLocationId");
	});

	it("does not place in the domain a player who has not entered the city", async () => {
		const snapshot = await buildGuildDomainSnapshot(visitor({ insideCity: false }), makeGuild({ domainCityId: CITY_ID }));

		expect(snapshot.isInCity).toBe(false);
	});

	it.each([
		{
			id: CHIEF_ID, isChief: true, isElder: false
		},
		{
			id: ELDER_ID, isChief: false, isElder: true
		}
	])("recognizes the role of the player $id", async ({
		id, isChief, isElder
	}) => {
		expect(await buildGuildDomainSnapshot(visitor({ id }), makeGuild())).toMatchObject({
			isChief, isElder
		});
	});
});
