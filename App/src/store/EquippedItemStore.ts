import { useSyncExternalStore } from "react";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";

/** An item just taken out of the reserve, and the one it replaced, if any. */
export type EquippedItem = {
	item: ItemWithDetails; replaced?: ItemWithDetails;
};

/** Core only answers that the swap went through: what it changed is kept here until a toast has said it. */
class EquippedItemStore {
	private equipped: EquippedItem | null = null;

	private readonly listeners = new Set<() => void>();

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): EquippedItem | null => this.equipped;

	public readonly announce = (equipped: EquippedItem): void => this.set(equipped);

	public readonly dismiss = (): void => this.set(null);

	private set(equipped: EquippedItem | null): void {
		this.equipped = equipped;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const equippedItemStore = new EquippedItemStore();

export function useEquippedItem(): EquippedItem | null {
	return useSyncExternalStore(equippedItemStore.subscribe, equippedItemStore.getSnapshot, equippedItemStore.getSnapshot);
}
