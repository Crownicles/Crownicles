import {
	useEffect, useState
} from "react";
import { FightPlayback } from "@/src/store/useFightPlayback";
import {
	currentExchange, movesEnergy
} from "@/src/display/FightExchange";
import {
	FIGHT_SPEEDS, FightSpeed
} from "@/src/display/FightMotion";

/** How long the recap of a turn holds the stage before the player may act. */
const RECAP_HOLD_MS: Readonly<Record<FightSpeed, number>> = {
	[FIGHT_SPEEDS.NORMAL]: 2000, [FIGHT_SPEEDS.FAST]: 1000
};

/** Whether the turn is being summed up: a pause between its last blow and the next choice, for which its events come back. A turn already read when the screen opens is not told again, and one that moved no energy has nothing to sum up. */
export function useExchangeRecap(playback: FightPlayback, {
	ownTurn, speed
}: {
	ownTurn: boolean; speed: FightSpeed;
}): boolean {
	const sequence = playback.logs.at(-1)?.sequence ?? 0;
	const settled = !playback.record && movesEnergy(currentExchange(playback.logs));
	const [readSequence, setReadSequence] = useState(settled ? sequence : 0);
	const holding = settled && ownTurn && readSequence !== sequence;
	useEffect(() => {
		if (!holding) {
			return undefined;
		}
		const timer = setTimeout(() => setReadSequence(sequence), RECAP_HOLD_MS[speed]);
		return (): void => clearTimeout(timer);
	}, [
		holding,
		sequence,
		speed
	]);
	return holding;
}
