import {
	Dispatch, SetStateAction, useEffect, useEffectEvent, useState
} from "react";
import { FightStatus } from "ws-packets/src/objects/Fight";
import {
	FightLogRecord, FightSnapshot, fightStore
} from "@/src/store/FightStore";
import { fightStoriesPreference } from "@/src/preferences/FightPreference";
import { useSwitchedOn } from "@/src/preferences/SwitchPreference";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	FIGHT_SPEEDS, FightSpeed
} from "@/src/display/FightMotion";
import {
	fightBlow, fightEmphasis, isMinorEvent
} from "@/src/display/FightExchange";

type PlaybackCursor = {
	fightId: string | undefined; sequence: number; impactSequence?: number; finishedSequence?: number; readSequence?: number;
};
type PlaybackControls = {
	speed: FightSpeed; paused: boolean;
};
export type FightPlayback = {
	record: FightLogRecord | undefined; status: FightStatus | null; logs: FightLogRecord[]; landed: boolean; impact: () => void; complete: () => void; finishMotion: () => void; reducedMotion: boolean;
};
type CursorState = [PlaybackCursor, Dispatch<SetStateAction<PlaybackCursor>>];
const READING_TIME = {
	MAXIMUM_MS: 6500, MS_PER_CHARACTER: 26, FAST_DIVISOR: 2
};

/** How long an event stays at least: a pet or a state passes quickly, a memorable blow is given time to sink in. */
const MINIMUM_READING_MS = {
	minor: 1300, major: 2500, critical: 3500, knockout: 4300
} as const;

function minimumReading(record: FightLogRecord): number {
	const emphasis = fightEmphasis(record);
	if (emphasis) {
		return MINIMUM_READING_MS[emphasis];
	}
	return isMinorEvent(record) ? MINIMUM_READING_MS.minor : MINIMUM_READING_MS.major;
}

function usePlaybackCursor(fight: FightSnapshot): CursorState {
	const fightId = fight.introduction?.fightId;
	const lastSequence = fight.logs.at(-1)?.sequence ?? 0;
	const [cursor, setCursor] = useState<PlaybackCursor>(() => ({
		fightId, sequence: fight.playedSequence
	}));
	if (fightId !== cursor.fightId) {
		setCursor({
			fightId, sequence: 0
		});
	}
	if (!fight.visible && cursor.sequence !== lastSequence) {
		setCursor({
			fightId, sequence: lastSequence
		});
	}
	return [cursor, setCursor];
}

function playbackStatus(current: FightStatus | null, record: FightLogRecord | undefined, impactSequence: number | undefined): FightStatus | null {
	if (!record) {
		return current;
	}
	if (record.sequence !== impactSequence) {
		return record.before ?? current;
	}
	return record.after ?? record.before ?? current;
}

/** Whether the blow being played has been struck; with nothing being played, every blow has. */
function hasLanded(record: FightLogRecord | undefined, cursor: PlaybackCursor): boolean {
	return !record || record.sequence === cursor.impactSequence;
}

function readingDuration(record: FightLogRecord | undefined, speed: FightSpeed, told: boolean): number {
	if (!record) {
		return 0;
	}
	const {
		story, outcome
	} = fightBlow(record, told);
	const length = (story?.length ?? 0) + (outcome?.length ?? 0);
	const duration = Math.max(minimumReading(record), Math.min(READING_TIME.MAXIMUM_MS, length * READING_TIME.MS_PER_CHARACTER));
	return speed === FIGHT_SPEEDS.FAST ? duration / READING_TIME.FAST_DIVISOR : duration;
}

function useReadingTime(record: FightLogRecord | undefined, controls: PlaybackControls, onRead: () => void): void {
	const finish = useEffectEvent((sequence: number | undefined): void => {
		if (sequence === record?.sequence) {
			onRead();
		}
	});
	const duration = readingDuration(record, controls.speed, useSwitchedOn(fightStoriesPreference));
	const sequence = record?.sequence;
	useEffect(() => {
		if (sequence === undefined || controls.paused) {
			return undefined;
		}
		const timer = setTimeout(() => finish(sequence), duration);
		return (): void => clearTimeout(timer);
	}, [
		controls.paused,
		sequence,
		duration
	]);
}

/**
 * The outcome is readable as soon as the action appears, so reading runs alongside the animation instead
 * of after it, and the next action waits for both. A busy phone delivers the two ends at once: neither can
 * tell the other is over, so moving on is decided from the state they both left.
 */
function useNextOnceEnded(record: FightLogRecord | undefined, cursor: PlaybackCursor, onEnded: () => void): void {
	const next = useEffectEvent(onEnded);
	const sequence = record?.sequence;
	const ended = sequence !== undefined && cursor.finishedSequence === sequence && cursor.readSequence === sequence;
	useEffect(() => {
		if (ended) {
			next();
		}
	}, [ended, sequence]);
}

export function useFightPlayback(fight: FightSnapshot, controls: PlaybackControls = {
	speed: FIGHT_SPEEDS.NORMAL, paused: false
}): FightPlayback {
	const reducedMotion = useReducedMotion();
	const [cursor, setCursor] = usePlaybackCursor(fight);
	const record = fight.visible ? fight.logs.find(entry => entry.sequence > cursor.sequence) : undefined;
	const impact = (): void => {
		if (record) {
			setCursor(previous => ({
				...previous, impactSequence: record.sequence
			}));
		}
	};
	const complete = (): void => {
		if (!record) {
			return;
		}
		setCursor(previous => ({
			fightId: previous.fightId, sequence: record.sequence
		}));
		if (fight.introduction) {
			fightStore.markPlayed(fight.introduction.fightId, record.sequence);
		}
	};

	const endPart = (ended: (sequence: number) => Partial<PlaybackCursor>) => (): void => {
		if (record) {
			setCursor(previous => ({
				...previous, ...ended(record.sequence)
			}));
		}
	};
	const finishMotion = endPart(sequence => ({
		impactSequence: sequence, finishedSequence: sequence
	}));
	const markRead = endPart(sequence => ({ readSequence: sequence }));
	useReadingTime(record, controls, markRead);
	useNextOnceEnded(record, cursor, complete);
	return {
		record,
		status: playbackStatus(fight.status, record, cursor.impactSequence),
		logs: fight.logs.filter(entry => entry.sequence <= (record?.sequence ?? cursor.sequence)),
		landed: hasLanded(record, cursor),
		impact,
		complete,
		finishMotion,
		reducedMotion
	};
}
