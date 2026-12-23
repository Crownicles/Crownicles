import { useState } from "react";
import { Animated } from "react-native";
import { ImpactFeedbackStyle } from "expo-haptics";
import { Haptics } from "@/src/design/Haptics";
import { Sounds } from "@/src/audio/Sounds";
import { FightLogRecord } from "@/src/store/FightStore";
import {
	fightEmphasis, fightVictim, isMinorEvent
} from "@/src/display/FightExchange";
import { fightCue } from "@/src/display/FightMotion";

/** How far the stage is thrown aside by a blow, in points. */
const SHAKE_FORCE = {
	major: 3, critical: 10, knockout: 14
} as const;
const SHAKE_STEP_MS = 45;

/** The stage swings from side to side, less and less, and ends where it was. */
const SHAKE_SWINGS = [
	1,
	-0.9,
	0.75,
	-0.6,
	0.4,
	-0.25,
	0
];

/** It also moves a little up and down. */
export const SHAKE_LIFT = 0.35;

/** Shakes the stage, and the phone, as a blow lands: a little for an ordinary one, hard for a critical or the last. */
export function useStageShake(): {
	offset: Animated.Value; shake: (record: FightLogRecord) => void;
} {
	const [offset] = useState(() => new Animated.Value(0));
	const shake = (record: FightLogRecord): void => {
		const emphasis = fightEmphasis(record);
		if (!emphasis && (isMinorEvent(record) || !fightVictim(fightCue(record.entry)))) {
			return;
		}
		const force = SHAKE_FORCE[emphasis ?? "major"];
		Haptics.impact(emphasis ? ImpactFeedbackStyle.Heavy : ImpactFeedbackStyle.Light);
		Sounds.play(emphasis ? "heavyBlow" : "blow");
		Animated.sequence(SHAKE_SWINGS.map(swing => Animated.timing(offset, {
			toValue: swing * force, duration: SHAKE_STEP_MS, useNativeDriver: true
		}))).start();
	};
	return {
		offset, shake
	};
}
