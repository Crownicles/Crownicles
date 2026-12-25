import takes from "../../assets/audio/takes.json";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import { music } from "@/src/audio/Music";
import { SoundVoice } from "@/src/audio/SoundVoice";
import { soundsPreference } from "@/src/preferences/AudioPreference";

/** The files are written by `scripts/sounds`, each already as loud as it should be next to the others. */
const EVERYDAY_FILES = {
	tab: require("../../assets/audio/tab.wav"),
	press: require("../../assets/audio/press.wav"),
	notch: require("../../assets/audio/notch.wav"),
	unfold: require("../../assets/audio/unfold.wav"),
	locked: require("../../assets/audio/locked.wav"),
	depart: require("../../assets/audio/depart.wav"),
	token: require("../../assets/audio/token.wav"),
	page: require("../../assets/audio/page.wav"),
	purse: require("../../assets/audio/purse.wav"),
	counter: require("../../assets/audio/counter.wav"),
	wound: require("../../assets/audio/wound.wav"),
	unlocked: require("../../assets/audio/unlocked.wav"),
	buckle: require("../../assets/audio/buckle.wav"),
	flask: require("../../assets/audio/flask.wav"),
	seal: require("../../assets/audio/seal.wav"),
	success: require("../../assets/audio/success.wav"),
	notice: require("../../assets/audio/notice.wav"),
	celebration: require("../../assets/audio/celebration.wav"),
	victory: require("../../assets/audio/victory.wav"),
	defeat: require("../../assets/audio/defeat.wav"),
	draw: require("../../assets/audio/draw.wav"),
	heavyBlow: require("../../assets/audio/heavyBlow.wav")
} as const;

/** Loaded for the time of a fight only: a phone does not keep that many players for nothing. */
const FIGHT_FILES = {
	pick: require("../../assets/audio/pick.wav"),
	blade: require("../../assets/audio/blade.wav"),
	flurry: require("../../assets/audio/flurry.wav"),
	blow: require("../../assets/audio/blow.wav"),
	jaws: require("../../assets/audio/jaws.wav"),
	shot: require("../../assets/audio/shot.wav"),
	flame: require("../../assets/audio/flame.wav"),
	frost: require("../../assets/audio/frost.wav"),
	lightning: require("../../assets/audio/lightning.wav"),
	wave: require("../../assets/audio/wave.wav"),
	venom: require("../../assets/audio/venom.wav"),
	curse: require("../../assets/audio/curse.wav"),
	guard: require("../../assets/audio/guard.wav"),
	boon: require("../../assets/audio/boon.wav"),
	rally: require("../../assets/audio/rally.wav"),
	miss: require("../../assets/audio/miss.wav")
} as const;

/** The same run on each ground: only the one of the road ahead is loaded. */
const DASH_FILES = {
	dashEarth: require("../../assets/audio/dashEarth.wav"),
	dashStone: require("../../assets/audio/dashStone.wav"),
	dashGrass: require("../../assets/audio/dashGrass.wav"),
	dashSand: require("../../assets/audio/dashSand.wav"),
	dashSnow: require("../../assets/audio/dashSnow.wav")
} as const;

/** The life of a pet: a stroke, one step higher each time, then one too many, a meal, a trip. Each is loaded when it is first called for. */
const PET_FILES = {
	trotGrass: require("../../assets/audio/trotGrass.wav"),
	trotStone: require("../../assets/audio/trotStone.wav"),
	trotSand: require("../../assets/audio/trotSand.wav"),
	petSlips: require("../../assets/audio/petSlips.wav"),
	petTriumph: require("../../assets/audio/petTriumph.wav"),
	petPuzzled: require("../../assets/audio/petPuzzled.wav"),
	petLetDown: require("../../assets/audio/petLetDown.wav"),
	petMeal: require("../../assets/audio/petMeal.wav"),
	petEmptyBowl: require("../../assets/audio/petEmptyBowl.wav"),
	caressNuzzle: require("../../assets/audio/caressNuzzle.wav"),
	caressPurr: require("../../assets/audio/caressPurr.wav"),
	caressWag: require("../../assets/audio/caressWag.wav"),
	caressStretch: require("../../assets/audio/caressStretch.wav"),
	caressMelt: require("../../assets/audio/caressMelt.wav"),
	caressLean: require("../../assets/audio/caressLean.wav"),
	caressSulk: require("../../assets/audio/caressSulk.wav")
} as const;

/** Too rare to be kept at hand: each is loaded when it is called for. */
const RARE_FILES = {
	foundEpic: require("../../assets/audio/foundEpic.wav"),
	foundLegendary: require("../../assets/audio/foundLegendary.wav"),
	foundMythical: require("../../assets/audio/foundMythical.wav")
} as const;
const SOUND_FILES = {
	...EVERYDAY_FILES, ...FIGHT_FILES, ...DASH_FILES, ...PET_FILES, ...RARE_FILES
} as const;
export type Sound = keyof typeof SOUND_FILES;

/** What the music keeps of its volume under the sounds which tell something; it does not move for the others. */
const MUSIC_SHARES: Partial<Record<Sound, number>> = {
	celebration: 0.1,
	victory: 0.1,
	defeat: 0.1,
	draw: 0.1,
	foundEpic: 0.1,
	foundLegendary: 0.1,
	foundMythical: 0.05,
	unlocked: 0.45,
	heavyBlow: 0.5,
	seal: 0.55,
	success: 0.6,
	wound: 0.6,
	petTriumph: 0.6,
	petLetDown: 0.6,
	petMeal: 0.6
};

/** The music comes back under the end of the sound, not after it. */
const SHARED_PART = 0.7;

/** Asked for twice at once by two parts of a screen, a sound is only heard once. */
const ECHO_MS = 60;

/** The sounds the music all but stops for are tunes: two at once would be a din, the one which began goes to its end. */
const TUNE_SHARE = 0.1;
let tuneStartedAt = 0;
let tuneEndsAt = 0;

/**
 * Heard again and again, a sound is told a little lower: enough to rest the ear, too little to be noticed. It starts afresh once left
 * alone. A blow is not softened: in a fight, each one counts.
 */
const REPEATS = {
	untouched: 3, softer: 0.9, softest: 0.6, forgottenMs: 60_000
} as const;

const voices = new Map<Sound, SoundVoice>();
const lastPlayed = new Map<Sound, number>();
const repeats = new Map<string, {
	count: number; at: number;
}>();

/** One voice per sound, kept for the next time: loading it again would make the sound late. */
function voiceOf(sound: Sound): SoundVoice {
	const known = voices.get(sound);
	if (known) {
		return known;
	}
	const voice = new SoundVoice(SOUND_FILES[sound], takes[sound]);
	voices.set(sound, voice);
	return voice;
}

/** The clock of a phone may be set back: what then seems to come from the future is long gone. */
function isWithin(since: number, until: number): boolean {
	const now = Date.now();
	return now >= since && now < until;
}

function isEcho(sound: Sound): boolean {
	const last = lastPlayed.get(sound) ?? 0;
	lastPlayed.set(sound, Date.now());
	return isWithin(last, last + ECHO_MS);
}

/** The run is the same sound on every ground. */
function familyOf(sound: Sound): string {
	return sound === "token" || sound in DASH_FILES ? "token" : sound;
}

function softened(sound: Sound): number {
	if (sound in FIGHT_FILES) {
		return 1;
	}
	const family = familyOf(sound);
	const last = repeats.get(family);
	const count = last && isWithin(last.at, last.at + REPEATS.forgottenMs) ? last.count + 1 : 1;
	repeats.set(family, {
		count, at: Date.now()
	});
	return Math.max(REPEATS.softest, REPEATS.softer ** Math.max(0, count - REPEATS.untouched));
}

function lengthOf(sound: Sound): number {
	const [take] = takes[sound];
	return take.end - take.start;
}

function isDrownedOut(sound: Sound): boolean {
	if ((MUSIC_SHARES[sound] ?? 1) > TUNE_SHARE) {
		return false;
	}
	if (isWithin(tuneStartedAt, tuneEndsAt)) {
		return true;
	}
	tuneStartedAt = Date.now();
	tuneEndsAt = tuneStartedAt + lengthOf(sound) * 1000;
	return false;
}

function isWelcome(sound: Sound): boolean {
	return !isEcho(sound) && !isDrownedOut(sound);
}

function makeRoomFor(sound: Sound): void {
	const share = MUSIC_SHARES[sound];
	if (share !== undefined) {
		music.makeRoom(share, lengthOf(sound) * SHARED_PART);
	}
}

async function playNow(sound: Sound, volume: number, take?: number): Promise<void> {
	await prepareAudioSession();
	makeRoomFor(sound);
	await voiceOf(sound).play(volume, take);
}

function prepare(sounds: readonly Sound[]): void {
	if (soundsPreference.isOn()) {
		prepareAudioSession()
			.then(() => sounds.forEach(voiceOf))
			.catch(() => undefined);
	}
}

/** Every sound of the app goes through here. Like a vibration it is a nicety: when it cannot play, nothing else is held up. */
export const Sounds = {
	play: (sound: Sound, volume = 1): void => {
		if (soundsPreference.isOn() && isWelcome(sound)) {
			playNow(sound, volume * softened(sound)).catch(() => undefined);
		}
	},

	/** A sound whose takes follow each other: this one, and not any of them. */
	playTake: (sound: Sound, take: number): void => {
		if (soundsPreference.isOn() && isWelcome(sound)) {
			playNow(sound, 1, take).catch(() => undefined);
		}
	},

	/** Loads the everyday ones ahead, so that the first press is heard on time too. */
	prepare: (): void => prepare(Object.keys(EVERYDAY_FILES) as Sound[]),

	/** One which is about to be needed. */
	prepareOne: (sound: Sound): void => prepare([sound]),

	prepareFight: (): void => prepare(Object.keys(FIGHT_FILES) as Sound[]),

	/** The fight is over: its sounds are put away. */
	endFight: (): void => {
		for (const sound of Object.keys(FIGHT_FILES) as Sound[]) {
			voices.get(sound)?.release();
			voices.delete(sound);
		}
	}
};
