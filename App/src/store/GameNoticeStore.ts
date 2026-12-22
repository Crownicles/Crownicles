import { useSyncExternalStore } from "react";
import {
	GameNotice, GameNoticeRes
} from "ws-packets/src/fromServer/common/GameNoticeRes";
import { WebSocketClient } from "@/src/networking/WebSocketClient";

/** What happened on the side of the player's actions, told one after the other. */
class GameNoticeStore {
	private queue: readonly GameNotice[] = [];

	private readonly listeners = new Set<() => void>();

	public constructor() {
		WebSocketClient.getInstance().registerPushedPacketHandler<GameNoticeRes>(GameNoticeRes.wireName, packet => this.set([...this.queue, packet.notice]));
	}

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): GameNotice | null => this.queue[0] ?? null;

	public readonly dismiss = (): void => this.set(this.queue.slice(1));

	public readonly reset = (): void => this.set([]);

	private set(queue: readonly GameNotice[]): void {
		this.queue = queue;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const gameNoticeStore = new GameNoticeStore();

export function useGameNotice(): GameNotice | null {
	return useSyncExternalStore(gameNoticeStore.subscribe, gameNoticeStore.getSnapshot, gameNoticeStore.getSnapshot);
}
