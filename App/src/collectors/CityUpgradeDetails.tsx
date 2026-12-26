import { ReactNode } from "react";
import { View } from "react-native";
import {
	CityMobileSnapshot, CityMobileUpgradeItem, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { materialName } from "@/src/display/Resources";
import {
	buysMaterials, missingMaterialUnits, upgradeForReaction, upgradePrice
} from "@/src/collectors/CityUpgrades";
import {
	AMOUNT_UNITS, formatMoney, formatNumber
} from "@/src/display/Amounts";
import { Note } from "@/src/design/Primitives";
import { plainStory } from "@/src/display/Markdown";
import { Hammer } from "@/src/design/FightIcons";
import type { RowConfirm } from "@/src/collectors/CityRows";
import {
	Figure, Figures, Gauge
} from "@/src/design/Sections";
import { UpgradeGain } from "@/src/components/UpgradeGain";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { i18n } from "@/src/translations/i18n";

const useStyles = createStyles(colors => ({
	materials: {
		borderRadius: Theme.radius, backgroundColor: colors.wash, overflow: "hidden"
	}
}));

type UpgradeMaterial = CityMobileUpgradeItem["materials"][number];

/** Each material as a bar filling up to what the upgrade asks: full and green when owned, gold for what the blacksmith will sell. */
function MaterialGauge({ material }: { material: UpgradeMaterial }): ReactNode {
	const colors = useColors();
	const owned = material.playerQuantity >= material.quantity;
	return <Gauge
		label={materialName(material.materialId)}
		value={`${formatNumber(material.playerQuantity)} / ${formatNumber(material.quantity)}`}
		ratio={material.quantity > 0 ? material.playerQuantity / material.quantity : 1}
		color={owned ? colors.green : colors.gold}
	/>;
}

/** Missing materials: the blacksmiths sell them, the home station only waits for them. */
function missingMaterialsNote(upgrade: CityMobileUpgradeItem): string {
	const count = missingMaterialUnits(upgrade);
	return upgrade.missingMaterialsCost > 0
		? i18n.t("app:city.anvil.materialsOffer", {
			count, price: formatMoney(upgrade.missingMaterialsCost)
		})
		: i18n.t("app:city.anvil.materialsMissing", { count });
}

/** The craftsman's fee when there is one, and the levels when nothing better can be said of what the upgrade brings. */
function workOrderFigures(upgrade: CityMobileUpgradeItem): Figure[] {
	return [
		...upgrade.gain
			? []
			: [
				{
					caption: i18n.t("app:city.anvil.levels"), value: `${formatNumber(upgrade.itemLevel)} → ${formatNumber(upgrade.nextLevel)}`
				}
			],
		...upgrade.upgradeCost > 0
			? [
				{
					caption: i18n.t("app:city.anvil.fee"), value: formatNumber(upgrade.upgradeCost), unit: AMOUNT_UNITS.MONEY
				}
			]
			: [],
		...upgrade.gemCost
			? [
				{
					caption: i18n.t("app:city.anvil.gemFee"), value: formatNumber(upgrade.gemCost), unit: AMOUNT_UNITS.GEM
				}
			]
			: []
	];
}

/** The work order laid out before the player commits: what the item gains, the craftsman's fee and the materials. */
function UpgradeWorkOrder({ upgrade }: { upgrade: CityMobileUpgradeItem }): ReactNode {
	const styles = useStyles();
	const figures = workOrderFigures(upgrade);
	return <>
		{upgrade.gain ? <UpgradeGain gain={upgrade.gain} /> : null}
		{figures.length > 0 ? <Figures items={figures} /> : null}
		{upgrade.materials.length > 0
			? <View style={styles.materials} testID="upgrade-materials">
				{upgrade.materials.map(material => <MaterialGauge key={material.materialId} material={material} />)}
			</View>
			: null}
		{upgrade.hasAllMaterials ? null : <Note>{missingMaterialsNote(upgrade)}</Note>}
	</>;
}

export function cityUpgradeDetails(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): ReactNode {
	const upgrade = upgradeForReaction(reaction, snapshot);
	return upgrade ? <UpgradeWorkOrder upgrade={upgrade} /> : null;
}

export function cityUpgradeConfirm(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): RowConfirm | undefined {
	const upgrade = upgradeForReaction(reaction, snapshot);
	if (!upgrade) {
		return undefined;
	}
	const buying = buysMaterials(reaction);
	const bill = upgradePrice(upgrade, buying);
	const wording = { price: plainStory(bill ?? "") };
	return {
		icon: Hammer,
		label: buying
			? i18n.t("app:city.anvil.buyAndUpgrade", wording)
			: i18n.t(bill ? "app:city.anvil.upgradeFor" : "app:city.anvil.upgrade", wording)
	};
}
