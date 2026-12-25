import {
	useEffect, useRef, useState
} from "react";

type KeptScroll = {
	place: string; offset: number;
};

/** Where the last page left was read down to, until the page that takes its place takes it back. */
let kept: KeptScroll | null = null;

export type ScrollPlace = {

	/** Where the page starts. */
	initialOffset: number;
	onOffset: (offset: number) => void;

	/** To call when leaving for somewhere the player comes back from: the next page of the same place resumes there. */
	keep: () => void;
};

/**
 * A page the server sends again after each errand is another page to React, which would start from the top.
 * The position is given back once, so a later visit starts from the top.
 */
export function useKeptScroll(place: string): ScrollPlace {
	const [initialOffset] = useState(() => kept?.place === place ? kept.offset : 0);
	const offset = useRef(initialOffset);
	useEffect(() => {
		kept = null;
	}, []);
	return {
		initialOffset,
		onOffset: (next: number): void => {
			offset.current = next;
		},
		keep: (): void => {
			kept = {
				place, offset: offset.current
			};
		}
	};
}
