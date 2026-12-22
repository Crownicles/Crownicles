import {
	useEffect, useSyncExternalStore
} from "react";

/** Whether the result of an action is on screen: what else happened waits until the player has read it. */
class OutcomeShownStore {
	private shown = false;

	private readonly listeners = new Set<() => void>();

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): boolean => this.shown;

	public readonly set = (shown: boolean): void => {
		this.shown = shown;
		for (const listener of this.listeners) {
			listener();
		}
	};
}

export const outcomeShownStore = new OutcomeShownStore();

export function useOutcomeShown(): boolean {
	return useSyncExternalStore(outcomeShownStore.subscribe, outcomeShownStore.getSnapshot, outcomeShownStore.getSnapshot);
}

/** Tells the rest of the app a result is being read, for as long as it is. */
export function useDeclareOutcomeShown(shown: boolean): void {
	useEffect(() => {
		outcomeShownStore.set(shown);
		return (): void => outcomeShownStore.set(false);
	}, [shown]);
}
