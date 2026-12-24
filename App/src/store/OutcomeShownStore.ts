import {
	useEffect, useSyncExternalStore
} from "react";

/** Whether something the player must read first is on screen: what else happened waits until they have. */
class ShownStore {
	private count = 0;

	private readonly listeners = new Set<() => void>();

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): boolean => this.count > 0;

	/** Counts one more thing on screen, until the returned function is called. */
	public readonly show = (): () => void => {
		this.change(1);
		return (): void => this.change(-1);
	};

	private change(by: number): void {
		this.count += by;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

const outcomes = new ShownStore();
const celebrations = new ShownStore();

function useShown(store: ShownStore): boolean {
	return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

function useDeclareShown(store: ShownStore, shown: boolean): void {
	useEffect(() => shown ? store.show() : undefined, [store, shown]);
}

/** Whether the result of an action is on screen. */
export function useOutcomeShown(): boolean {
	return useShown(outcomes);
}

/** Tells the rest of the app a result is being read, for as long as it is. */
export function useDeclareOutcomeShown(shown: boolean): void {
	useDeclareShown(outcomes, shown);
}

/** Whether a window dims the whole app: a toast under it would go by unread. */
export function useCelebrationShown(): boolean {
	return useShown(celebrations);
}

export function useDeclareCelebrationShown(): void {
	useDeclareShown(celebrations, true);
}
