import { useSyncExternalStore } from "react";
import { AppStateRes } from "ws-packets/src/fromServer/appState/AppStateRes";
import type { AppStateFlag } from "ws-packets/src/objects/AppState";
import type {
	useAppState, useAppStateChange, withChange
} from "@/src/store/AppState";

type AppStateHooks = {
	useAppState: typeof useAppState; useAppStateChange: typeof useAppStateChange;
};

function emptyState(): AppStateRes {
	return Object.assign(new AppStateRes(), {
		seen: [], reveals: [], unrevealedBadges: []
	});
}

/**
 * Stands in for the state Core keeps, for screens rendered without a socket: a change applies at
 * once, as the real hook draws it before Core answers.
 *
 * Usage: `jest.mock("@/src/store/AppState", () => require("@/src/testing/fakeAppState").fakeAppState.hooks)`.
 */
class FakeAppState {
	private state = emptyState();

	private readonly listeners = new Set<() => void>();

	public readonly hooks: AppStateHooks = {
		useAppState: () => ({
			status: "ready", data: useSyncExternalStore(this.subscribe, this.snapshot)
		}),
		useAppStateChange: () => change => this.set(jest.requireActual<{ withChange: typeof withChange }>("@/src/store/AppState").withChange(this.state, change))
	};

	public reset(): void {
		this.set(emptyState());
	}

	/** Core already kept this flag. */
	public see(flag: AppStateFlag): void {
		this.set(Object.assign(new AppStateRes(), this.state, { seen: [...this.state.seen, flag] }));
	}

	private readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	private readonly snapshot = (): AppStateRes => this.state;

	private set(state: AppStateRes): void {
		this.state = state;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const fakeAppState = new FakeAppState();
