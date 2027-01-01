import {
	useEffect, useRef, useState
} from "react";

/** How many strokes in a row a pet tolerates before walking off for a moment. */
export const PET_PATIENCE = {
	STROKES: 5, WITHIN_MS: 6_000, SULK_MS: 5_000
};

export type PetPatience = {
	strokes: number;
	hadEnough: boolean;

	/** Counts one more stroke; how many it makes in a row, for whoever answers it at once. */
	stroke: () => number;
};

/**
 * Counts the strokes a pet has just received.
 *
 * A caress changes nothing in the game, so running out of patience is only a matter of manners and
 * belongs here rather than on the server.
 */
export function usePetPatience(): PetPatience {
	const [strokes, setStrokes] = useState(0);
	const [hadEnough, setHadEnough] = useState(false);
	const recent = useRef<number[]>([]);
	useEffect(() => {
		if (!hadEnough) {
			return undefined;
		}
		const forgiveness = setTimeout(() => {
			recent.current = [];
			setHadEnough(false);
		}, PET_PATIENCE.SULK_MS);
		return (): void => clearTimeout(forgiveness);
	}, [hadEnough]);
	const stroke = (): number => {
		const now = Date.now();
		recent.current = [...recent.current.filter(at => now - at < PET_PATIENCE.WITHIN_MS), now];
		setStrokes(count => count + 1);
		if (recent.current.length >= PET_PATIENCE.STROKES) {
			setHadEnough(true);
		}
		return recent.current.length;
	};
	return {
		strokes, hadEnough, stroke
	};
}
