import {
	useEffect, useState, useSyncExternalStore
} from "react";

type Turn = number;

/**
 * Toasts all come down at the same place, whoever asks for them: they take turns, in the order they were
 * asked for, so that one never covers another.
 */
class ToastQueue {
	private line: readonly Turn[] = [];

	private lastTurn = 0;

	private readonly listeners = new Set<() => void>();

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly current = (): Turn | undefined => this.line[0];

	public readonly take = (): Turn => ++this.lastTurn;

	public join(turn: Turn): () => void {
		this.update([...this.line, turn]);
		return (): void => this.update(this.line.filter(waiting => waiting !== turn));
	}

	private update(line: readonly Turn[]): void {
		this.line = line;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

const toastQueue = new ToastQueue();

/** Whether it is this toast's turn. Once it has been told, `next` sends whatever it says next to the back of the line. */
export function useToastQueue(): {
	turn: Turn; shown: boolean; next: () => void;
} {
	const [turn, setTurn] = useState(toastQueue.take);
	const current = useSyncExternalStore(toastQueue.subscribe, toastQueue.current, toastQueue.current);
	useEffect(() => toastQueue.join(turn), [turn]);
	return {
		turn, shown: current === turn, next: () => setTurn(toastQueue.take())
	};
}
