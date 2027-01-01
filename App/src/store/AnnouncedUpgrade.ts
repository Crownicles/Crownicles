import { ItemUpgradeGain } from "ws-packets/src/fromServer/collectors/families/CityCollectors";
import { ItemUpgradeRes } from "ws-packets/src/fromServer/report/ItemUpgradeRes";
import { oneTimeMemory } from "@/src/store/OneTimeMemory";

/** The gain an upgrade was said to bring, from the press on "upgrade" to the news of the craftsman's work. */
export const announcedUpgrade = oneTimeMemory<ItemUpgradeGain>();

/** An upgrade refused, then another one done: only the gain of the item now at that level may be told. */
export function gainOf(outcome: ItemUpgradeRes, gain: ItemUpgradeGain | undefined): ItemUpgradeGain | undefined {
	const upgraded = gain?.upgraded;
	return upgraded?.id === outcome.itemId && upgraded.itemCategory === outcome.itemCategory && upgraded.itemLevel === outcome.itemLevel ? gain : undefined;
}
