import { Sound } from "@/src/audio/Sounds";
import {
	fightEmphasis, isMinorEvent
} from "@/src/display/FightExchange";
import {
	fightCue, FightMotion
} from "@/src/display/FightMotion";
import { FightLogRecord } from "@/src/store/FightStore";

/** What each gesture sounds like as it lands. Catching one's breath or being dazed makes no noise. */
const SOUND_OF_MOTION: Readonly<Record<FightMotion, Sound | null>> = {
	slash: "blade",
	pierce: "blade",
	mimic: "blade",
	rapid: "flurry",
	claw: "flurry",
	heavy: "blow",
	return: "blow",
	quake: "heavyBlow",
	bite: "jaws",
	shot: "shot",
	flame: "flame",
	frost: "frost",
	lightning: "lightning",
	wave: "wave",
	poison: "venom",
	curse: "curse",
	drain: "curse",
	shield: "guard",
	blessing: "boon",
	heal: "boon",
	roar: "rally",
	summon: "rally",
	charge: "rally",
	dodge: "miss",
	rest: null,
	debuff: null
};

/** A pet fights in the shadow of its owner. */
const PET_VOLUME = 0.55;

export type FightSound = {
	sound: Sound; volume: number;
};

/**
 * What is heard as an action lands. A state which gnaws its bearer turn after turn is only seen: told each time,
 * it would soon be all one hears. A memorable blow adds its weight to the sound of its gesture.
 */
export function soundsOfAction(record: FightLogRecord): FightSound[] {
	const cue = fightCue(record.entry);
	if (cue.periodic) {
		return [];
	}
	const heard = new Set<Sound>();
	const gesture = cue.missed ? "miss" : SOUND_OF_MOTION[cue.motion];
	if (gesture) {
		heard.add(gesture);
	}
	if (fightEmphasis(record)) {
		heard.add("heavyBlow");
	}
	return [...heard].map(sound => ({
		sound, volume: isMinorEvent(record) ? PET_VOLUME : 1
	}));
}
