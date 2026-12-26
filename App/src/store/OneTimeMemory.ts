/** What a page said before an action, kept until the news of its result, which the server sends without repeating it. */
export type OneTimeMemory<T> = {
	remember: (value: T | undefined) => void;

	/** Given back once: the next action makes its own promises. */
	take: () => T | undefined;
};

export function oneTimeMemory<T>(): OneTimeMemory<T> {
	let kept: T | undefined;
	return {
		remember: (value): void => {
			kept = value;
		},
		take: (): T | undefined => {
			const value = kept;
			kept = undefined;
			return value;
		}
	};
}
