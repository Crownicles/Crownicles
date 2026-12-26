import { useSyncExternalStore } from "react";

type Listener = () => void;

/**
 * The server closes the session as it deletes the account, so the player is back on the login screen before the screen
 * that asked can answer them: what happened is kept here for the login screen to say.
 */
class AccountDeletedStore {
	private deleted = false;

	private readonly listeners = new Set<Listener>();

	private set(deleted: boolean): void {
		this.deleted = deleted;
		for (const listener of this.listeners) {
			listener();
		}
	}

	public readonly announce = (): void => this.set(true);

	public readonly dismiss = (): void => this.set(false);

	public readonly getSnapshot = (): boolean => this.deleted;

	public readonly subscribe = (listener: Listener): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};
}

export const accountDeletedStore = new AccountDeletedStore();

export function useAccountDeleted(): boolean {
	return useSyncExternalStore(accountDeletedStore.subscribe, accountDeletedStore.getSnapshot, accountDeletedStore.getSnapshot);
}
