import blocks from "../../assets/audio/music/blocks.json";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import {
	MUSIC_PIECES, MusicPiece
} from "@/src/audio/MusicPiece";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";
import { PieceLoop } from "@/src/audio/PieceLoop";

const PIECE_FILES: Record<MusicPiece, number> = {
	road: require("../../assets/audio/music/road.m4a"),
	city: require("../../assets/audio/music/city.m4a"),
	forest: require("../../assets/audio/music/forest.m4a"),
	water: require("../../assets/audio/music/water.m4a"),
	mountain: require("../../assets/audio/music/mountain.m4a"),
	castle: require("../../assets/audio/music/castle.m4a"),
	island: require("../../assets/audio/music/island.m4a"),
	fight: require("../../assets/audio/music/fight.m4a"),
	boss: require("../../assets/audio/music/boss.m4a")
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

/** Plays the piece of the moment. The one left behind fades away, and goes on from there when it comes back. */
class Music {
	private readonly loops = new Map<MusicPiece, PieceLoop>();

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
			this.resume(this.current);
			return;
		}
		this.leave(this.current);
	};

	/** Asked for again while it was fading away. The phone may have paused it meanwhile. */
	private resume(piece: MusicPiece): void {
		this.loopOf(piece).play()
			.catch((error: unknown) => console.warn("The music could not go on", error));
		this.fadeTo(piece, MUSIC_VOLUME);
	}

	private leave(piece: MusicPiece): void {
		this.fadeTo(piece, 0, () => {
			this.silence(piece);
			this.current = null;
			this.start();
		});
	}

	/** A place goes on where it was left; a fight is a new one every time. */
	private silence(piece: MusicPiece): void {
		const loop = this.loopOf(piece);
		if (piece === MUSIC_PIECES.FIGHT || piece === MUSIC_PIECES.BOSS) {
			loop.rewind();
			return;
		}
		loop.pause();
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
		if (this.wanted !== piece || this.current !== null) {
			return;
		}
		this.current = piece;
		const loop = this.loopOf(piece);
		loop.volume = 0;
		this.fadeTo(piece, MUSIC_VOLUME);
		await loop.play();
	}

	private loopOf(piece: MusicPiece): PieceLoop {
		const known = this.loops.get(piece);
		if (known) {
			return known;
		}
		const loop = new PieceLoop(PIECE_FILES[piece], blocks[piece]);
		this.loops.set(piece, loop);
		return loop;
	}

	private stopFading(): void {
		if (this.fade) {
			clearInterval(this.fade);
			this.fade = null;
		}
	}

	private fadeTo(piece: MusicPiece, target: number, done?: () => void): void {
		this.stopFading();
		const loop = this.loopOf(piece);
		const step = MUSIC_VOLUME * MUSIC_TIMING.fadeStepMs / MUSIC_TIMING.fadeMs;
		this.fade = setInterval(() => {
			const left = target - loop.volume;
			if (Math.abs(left) > step) {
				loop.volume += Math.sign(left) * step;
				return;
			}
			loop.volume = target;
			this.stopFading();
			done?.();
		}, MUSIC_TIMING.fadeStepMs);
	}
}

export const music = new Music();
