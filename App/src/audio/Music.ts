import {
	AudioPlayer, createAudioPlayer
} from "expo-audio";
import entries from "../../assets/audio/music/entries.json";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import { MusicPiece } from "@/src/audio/MusicPiece";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";

const PIECE_FILES: Record<MusicPiece, number> = {
	road: require("../../assets/audio/music/road.m4a"),
	city: require("../../assets/audio/music/city.m4a"),
	forest: require("../../assets/audio/music/forest.m4a"),
	island: require("../../assets/audio/music/island.m4a"),
	fight: require("../../assets/audio/music/fight.m4a")
};

/** Under the sounds: a presence, not a concert. */
const MUSIC_VOLUME = 0.35;

export const MUSIC_TIMING = {
	/** Half of the sessions last less than two minutes: the music does not wait long to come in. */
	beforeFirstMs: 1_000,

	/** Another app is playing: come back to see later. */
	otherAudioMs: 30_000,
	fadeMs: 700,
	fadeStepMs: 50
} as const;

/** Most sessions are short: coming in at another passage each time avoids always hearing the same first bars. */
function randomEntry(piece: MusicPiece): number {
	const passages = entries[piece];
	return passages[Math.floor(Math.random() * passages.length)] ?? 0;
}

/** Loops the piece of the moment. The one left behind fades away, and goes on from there when it comes back. */
class Music {
	private readonly players = new Map<MusicPiece, AudioPlayer>();

	private wanted: MusicPiece | null = null;

	/** What is heard, fading or not. */
	private current: MusicPiece | null = null;

	private wait: ReturnType<typeof setTimeout> | null = null;

	private fade: ReturnType<typeof setInterval> | null = null;

	public readonly want = (piece: MusicPiece | null): void => {
		if (this.wanted === piece) {
			return;
		}
		this.wanted = piece;
		this.stopWaiting();
		if (this.current === null) {
			this.startIn(MUSIC_TIMING.beforeFirstMs);
			return;
		}
		if (this.current === piece) {
			this.players.get(piece)?.play();
			this.fadeTo(this.current, MUSIC_VOLUME);
			return;
		}
		this.leave(this.current);
	};

	private leave(piece: MusicPiece): void {
		this.fadeTo(piece, 0, () => {
			this.players.get(piece)?.pause();
			this.current = null;
			this.start();
		});
	}

	private stopWaiting(): void {
		if (this.wait) {
			clearTimeout(this.wait);
			this.wait = null;
		}
	}

	/** Out of silence, whatever plays on the phone is another app: the music waits for it to be done. */
	private startIn(delay: number): void {
		if (this.wanted === null) {
			return;
		}
		this.wait = setTimeout(() => {
			this.wait = null;
			if (isOtherAudioPlaying()) {
				this.startIn(MUSIC_TIMING.otherAudioMs);
				return;
			}
			this.start();
		}, delay);
	}

	private start(): void {
		if (this.wanted) {
			this.play(this.wanted).catch((error: unknown) => console.warn("The music could not start", error));
		}
	}

	private async play(piece: MusicPiece): Promise<void> {
		await prepareAudioSession();
		const player = this.players.get(piece) ?? await this.load(piece);
		if (this.wanted !== piece || this.current !== null) {
			return;
		}
		this.current = piece;
		player.volume = 0;
		player.play();
		this.fadeTo(piece, MUSIC_VOLUME);
	}

	private async load(piece: MusicPiece): Promise<AudioPlayer> {
		const player = createAudioPlayer(PIECE_FILES[piece], { keepAudioSessionActive: true });
		this.players.set(piece, player);
		player.loop = true;
		await player.seekTo(randomEntry(piece));
		return player;
	}

	private stopFading(): void {
		if (this.fade) {
			clearInterval(this.fade);
			this.fade = null;
		}
	}

	private fadeTo(piece: MusicPiece, target: number, done?: () => void): void {
		this.stopFading();
		const player = this.players.get(piece);
		if (!player) {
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
			done?.();
		}, MUSIC_TIMING.fadeStepMs);
	}
}

export const music = new Music();
