import {
	AudioPlayer, createAudioPlayer
} from "expo-audio";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import { soundsPreference } from "@/src/preferences/AudioPreference";

/** The files are written by `scripts/compose-sounds.py`, each already as loud as it should be next to the others. */
const SOUND_FILES = {
	tab: require("../../assets/audio/tab.wav"),
	press: require("../../assets/audio/press.wav"),
	refusal: require("../../assets/audio/refusal.wav"),
	success: require("../../assets/audio/success.wav"),
	celebration: require("../../assets/audio/celebration.wav"),
	defeat: require("../../assets/audio/defeat.wav"),
	blow: require("../../assets/audio/blow.wav"),
	heavyBlow: require("../../assets/audio/heavyBlow.wav")
} as const;
type Sound = keyof typeof SOUND_FILES;

const players = new Map<Sound, AudioPlayer>();

/** One player per sound, kept for the next time: loading it again would make the sound late. */
function playerOf(sound: Sound): AudioPlayer {
	const known = players.get(sound);
	if (known) {
		return known;
	}
	const player = createAudioPlayer(SOUND_FILES[sound], { keepAudioSessionActive: true });
	players.set(sound, player);
	return player;
}

async function playFromStart(sound: Sound): Promise<void> {
	await prepareAudioSession();
	const player = playerOf(sound);
	await player.seekTo(0);
	player.play();
}

/** Every sound of the app goes through here. Like a vibration it is a nicety: when it cannot play, nothing else is held up. */
export const Sounds = {
	play: (sound: Sound): void => {
		if (soundsPreference.isOn()) {
			playFromStart(sound).catch(() => undefined);
		}
	},

	/** Loads them all ahead, so that the first press is heard on time too. */
	prepare: (): void => {
		if (soundsPreference.isOn()) {
			prepareAudioSession()
				.then(() => (Object.keys(SOUND_FILES) as Sound[]).forEach(playerOf))
				.catch(() => undefined);
		}
	}
};
