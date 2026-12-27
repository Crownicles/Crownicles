import {
	render, screen
} from "@testing-library/react-native";
import {
	CITY_REACTION_KINDS, CityMobileSnapshot, CityMobileUpgradeItem, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { MainItem } from "ws-packets/src/objects/MainItem";
import { submenuSections } from "@/src/collectors/CitySubmenuSections";
import { cityReactionLock } from "@/src/collectors/CityReactionLocks";
import { cityRowSubtitle } from "@/src/collectors/CityRowSubtitle";
import { cityRowEnd } from "@/src/collectors/CityRowEnd";
import {
	cityUpgradeConfirm, cityUpgradeDetails
} from "@/src/collectors/CityUpgradeDetails";
import type { CityListItem } from "@/src/collectors/CityCollector";

const deps = {
	homeFeatureItems: (): [] => [], gardenPlotItems: (): [] => [], enchantmentCatalogItems: (): [] => []
};

function upgradeReaction(buyMaterials: boolean): ReactionCollectorReaction {
	return {
		type: CITY_REACTION_KINDS.BLACKSMITH_UPGRADE,
		data: {
			slot: 0, itemCategory: 0, buyMaterials
		}
	} as ReactionCollectorReaction;
}

function upgrade(overrides: Partial<CityMobileUpgradeItem> = {}): CityMobileUpgradeItem {
	return {
		slot: 0,
		itemId: 10,
		itemCategory: 0,
		itemLevel: 2,
		nextLevel: 3,
		upgradeCost: 1_000,
		missingMaterialsCost: 400,
		hasAllMaterials: false,
		canUpgrade: false,
		canBuyAndUpgrade: false,
		materials: [
			{
				materialId: 1, quantity: 3, playerQuantity: 1
			},
			{
				materialId: 2, quantity: 1, playerQuantity: 4
			}
		],
		...overrides
	};
}

function forge(item: CityMobileUpgradeItem, playerMoney = 0): CityMobileSnapshot {
	return { blacksmith: {
		playerMoney, upgradeableItems: [item], enchantmentTransfers: [], beyondReachItems: []
	} };
}

function shownVariants(snapshot: CityMobileSnapshot): (boolean | undefined)[] {
	const entries = [false, true].map((buyMaterials, index) => ({
		reaction: upgradeReaction(buyMaterials), index
	}));
	return submenuSections("blacksmith", entries, snapshot, deps)[0].items
		.flatMap((item: CityListItem) => item.kind === "reaction" ? [(item.entry.reaction.data as { buyMaterials: boolean }).buyMaterials] : []);
}

describe("blacksmith upgrade", () => {
	it("lays an item once on the anvil, offering to buy the materials only when some are missing", () => {
		expect(shownVariants(forge(upgrade()))).toEqual([true]);
		expect(shownVariants(forge(upgrade({ hasAllMaterials: true })))).toEqual([false]);
	});

	it("tells a player short of coins how much the whole bill lacks, materials included", () => {
		const lock = cityReactionLock(upgradeReaction(true), forge(upgrade(), 1_100), Date.UTC(2026, 9, 15));

		expect(lock?.reason).toMatch(/^Il vous manque 300/u);
	});

	it("sums the row up: levels, how many materials are missing, and the whole bill", () => {
		const snapshot = forge(upgrade());

		expect(cityRowSubtitle(upgradeReaction(true), snapshot)).toBe("Niveau 2 → 3 · 2 matériaux manquants");
		expect(cityRowEnd(upgradeReaction(true), snapshot)).toMatch(/^1\s400/u);
	});

	it("lays out the work order: levels, the blacksmith's fee, each material and the offer to sell the missing ones", async () => {
		const snapshot = forge(upgrade(), 5_000);
		await render(<>{cityUpgradeDetails(upgradeReaction(true), snapshot)}</>);

		expect(screen.getByText("2 → 3")).toBeTruthy();
		expect(screen.getByText("1 000")).toBeTruthy();
		expect(screen.getByText("1 / 3")).toBeTruthy();
		expect(screen.getByText("4 / 1")).toBeTruthy();
		expect(screen.getByText(/Il vous manque 2 matériaux : rassemblez-les, ou laissez le forgeron vous les vendre pour 400/u)).toBeTruthy();
		expect(cityUpgradeConfirm(upgradeReaction(true), snapshot)?.label).toMatch(/^Acheter les matériaux et améliorer · 1\s400/u);
	});

	it("names the plain upgrade with its price, without any offer: the row already tells the levels", async () => {
		const snapshot = forge(upgrade({
			hasAllMaterials: true, missingMaterialsCost: 0
		}), 5_000);
		await render(<>{cityUpgradeDetails(upgradeReaction(false), snapshot)}</>);

		expect(screen.queryByText(/Il vous manque/u)).toBeNull();
		expect(cityUpgradeConfirm(upgradeReaction(false), snapshot)?.label).toMatch(/^Améliorer · 1\s000/u);
	});

	it("shows what the upgrade brings instead of repeating the levels, once the server says it", async () => {
		const stat = (value: number): MainItem["attack"] => ({
			baseValue: value === 0 ? 0 : 24, upgradeValue: value === 0 ? 0 : value - 24, maxValue: 999
		});
		const item = (itemLevel: number, attack: number): MainItem => ({
			id: 10, rarity: 2, itemCategory: 0, itemLevel, attack: stat(attack), defense: stat(0), speed: stat(0)
		});
		const snapshot = forge(upgrade({
			upgradeCost: 0,
			gain: {
				current: item(2, 24), upgraded: item(3, 27)
			}
		}), 5_000);
		await render(<>{cityUpgradeDetails(upgradeReaction(true), snapshot)}</>);

		expect(screen.getByText("Attaque")).toBeTruthy();
		expect(screen.getByText("24")).toBeTruthy();
		expect(screen.getByText("27")).toBeTruthy();
		expect(screen.getByText("+3")).toBeTruthy();
		expect(screen.queryByText("Défense")).toBeNull();
		expect(screen.queryByText("2 → 3")).toBeNull();
	});

	it("announces the gems the royal blacksmith asks for, and names them when they are what is missing", async () => {
		const reaction = {
			...upgradeReaction(false), type: CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE
		} as ReactionCollectorReaction;
		const snapshot: CityMobileSnapshot = { royalBlacksmith: {
			status: "ready",
			playerLevel: 120,
			requiredPlayerLevel: 100,
			playerMoney: 5_000,
			playerGems: 1,
			upgradeableItems: [
				upgrade({
					hasAllMaterials: true, missingMaterialsCost: 0, gemCost: 4
				})
			]
		} };
		await render(<>{cityUpgradeDetails(reaction, snapshot)}</>);

		expect(screen.getByText("Supplément en gemmes")).toBeTruthy();
		expect(cityRowEnd(reaction, snapshot)).toMatch(/^1\s000 .* et 4/u);
		expect(cityUpgradeConfirm(reaction, snapshot)?.label).toMatch(/1\s000 .* et 4/u);
		expect(cityReactionLock(reaction, snapshot, Date.UTC(2026, 9, 15))?.reason).toMatch(/^Il vous manque 3/u);
	});
});
