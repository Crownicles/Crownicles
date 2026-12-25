import type { Benefit } from "@/src/components/Benefits";
import { i18n } from "@/src/translations/i18n";

/** A first home opens the apartments too: told before buying, then again while the player looks at what they own. */
export function firstHomeBenefits(): Benefit[] {
	return [
		"bed",
		"chest",
		"apartments"
	].map(key => ({
		key,
		iconPath: key === "apartments" ? "city.apartmentNotary.buy" : `city.homeUpgrades.${key}`,
		title: i18n.t(`app:city.firstHome.${key}.title`),
		description: i18n.t(`app:city.firstHome.${key}.description`)
	}));
}
