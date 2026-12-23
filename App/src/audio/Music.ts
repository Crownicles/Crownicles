import {
	AudioPlayer, createAudioPlayer
} from "expo-audio";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";

/** Under the sounds: a presence, not a concert. */
const MUSIC_VOLUME = 0.35;

export const MUSIC_TIMING = {
	/** The game opens in silence, the music comes after. */
	beforeFirstMs: 4_000,

	/** The piece is told once, then leaves room: a loop is what makes a music tiring. */
	betweenTwoMs: 150_000,

	/** Another app is playing: come back to see later. */
	otherAudioMs: 30_000,
	fadeMs: 1_200,
	fadeStepMs: 50
} as const;

/** Plays the piece from time to time while it is wanted, and lets it fade away when it no longer is. */
class Music {
	private player: AudioPlayer | null = null;

	private wanted = false;

	private playing = false;

	private wait: ReturnType<typeof setTimeout> | null = null;

	private fade: ReturnType<typeof setInterval> | null = null;

	public readonly want = (wanted: boolean): void => {
		if (this.wanted === wanted) {
			return;
		}
		this.wanted = wanted;
		if (!wanted) {
			this.stopWaiting();
			this.fadeTo(0);
			return;
		}
		if (this.playing) {
			this.resume();
			return;
		}
		this.playIn(MUSIC_TIMING.beforeFirstMs);
	};

	private stopWaiting(): void {
		if (this.wait) {
			clearTimeout(this.wait);
			this.wait = null;
		}
	}

	private playIn(delay: number): void {
		this.stopWaiting();
		this.wait = setTimeout(() => {
			this.wait = null;
			this.start().catch((error: unknown) => console.warn("The music could not start", error));
		}, delay);
	}

	private async start(): Promise<void> {
		if (isOtherAudioPlaying()) {
			this.playIn(MUSIC_TIMING.otherAudioMs);
			return;
		}
		await prepareAudioSession();
		const player = this.load();
		await player.seekTo(0);
		if (!this.wanted || this.playing) {
			return;
		}
		this.stopFading();
		this.playing = true;
		player.volume = MUSIC_VOLUME;
		player.play();
	}

	/** Back from a fight, or switched on again: the piece goes on where it was left. */
	private resume(): void {
		if (!this.fade && isOtherAudioPlaying()) {
			this.playing = false;
			this.playIn(MUSIC_TIMING.otherAudioMs);
			return;
		}
		this.player?.play();
		this.fadeTo(MUSIC_VOLUME);
	}

	private load(): AudioPlayer {
		if (this.player) {
			return this.player;
		}
		const player = createAudioPlayer(require("../../assets/audio/music.m4a"), { keepAudioSessionActive: true });
		player.addListener("playbackStatusUpdate", status => {
			if (status.didJustFinish) {
				this.finished();
			}
		});
		this.player = player;
		return player;
	}

	private finished(): void {
		this.stopFading();
		this.playing = false;
		if (this.wanted) {
			this.playIn(MUSIC_TIMING.betweenTwoMs);
		}
	}

	private stopFading(): void {
		if (this.fade) {
			clearInterval(this.fade);
			this.fade = null;
		}
	}

	private fadeTo(target: number): void {
		this.stopFading();
		const player = this.player;
		if (!player || !this.playing) {
			return;
		}
		const step = MUSIC_VOLUME * MUSIC_TIMING.fadeStepMs / MUSIC_TIMING.fadeMs;
		this.fade = setInterval(() => {
			const left = target - player.volume;
			if (Math.abs(left) > step) {
				player.volume += Math.sign(left) * step;
				return;
			}
			player.volume = target;
			this.stopFading();
			if (target === 0) {
				player.pause();
			}
		}, MUSIC_TIMING.fadeStepMs);
	}
}

export const music = new Music();
