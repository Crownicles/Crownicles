import { useSyncExternalStore } from "react";
import { ItemFoundRes } from "ws-packets/src/fromServer/inventory/ItemFoundRes";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

const NOTHING: readonly ItemWithDetails[] = [];

/** The items that went straight into the inventory, until the story that brought them, or a toast, has named them. */
class FoundItemStore {
	private items = NOTHING;

	private readonly listeners = new Set<() => void>();

	public constructor() {
		WebSocketClient.getInstance().registerPushedPacketHandler<ItemFoundRes>(ItemFoundRes.wireName, packet => {
			// A find that does not fit is told by the choice, the sale or the destruction that follows.
			if (packet.kept) {
				this.set([...this.items, packet.item]);
			}
		});
	}

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): readonly ItemWithDetails[] => this.items;

	public readonly dismiss = (): void => this.set(this.items.slice(1));

	public readonly reset = (): void => this.set(NOTHING);

	private set(items: readonly ItemWithDetails[]): void {
		this.items = items;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const foundItemStore = new FoundItemStore();

export function useFoundItems(): readonly ItemWithDetails[] {
	return useSyncExternalStore(foundItemStore.subscribe, foundItemStore.getSnapshot, foundItemStore.getSnapshot);
}
