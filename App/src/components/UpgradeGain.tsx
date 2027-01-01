import { ReactNode } from "react";
import { ItemUpgradeGain } from "ws-packets/src/fromServer/collectors/families/CityCollectors";
import { ItemDetails } from "@/src/components/ItemDetails";
import { i18n } from "@/src/translations/i18n";

/** What an upgrade brings, value by value, laid out like the comparison of two items. */
export function UpgradeGain({ gain }: { gain: ItemUpgradeGain }): ReactNode {
	return <ItemDetails item={gain.upgraded} reference={gain.current} tags={{
		compared: i18n.t("app:city.anvil.before"), shown: i18n.t("app:city.anvil.after")
	}} />;
}
