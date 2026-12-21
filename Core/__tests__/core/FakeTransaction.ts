import {
	CLS_TRANSACTION_KEY, runInChildContext
} from "../../../Lib/src/locks/CLSNamespace";

/** Commit callbacks run in registration order, and are dropped when the transaction body throws. */
export async function runInFakeTransaction<R>(body: () => Promise<R>): Promise<R> {
	const callbacks: (() => unknown)[] = [];
	const transaction = {
		afterCommit(callback: () => unknown): void {
			callbacks.push(callback);
		}
	};
	const result = await runInChildContext({ [CLS_TRANSACTION_KEY]: transaction }, body);
	for (const callback of callbacks) {
		await callback();
	}
	return result;
}
