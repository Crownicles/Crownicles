import blocks from "../../assets/audio/music/blocks.json";
import { prepareAudioSession } from "@/src/audio/AudioSession";
import {
	MUSIC_PIECES, MusicPiece
} from "@/src/audio/MusicPiece";
import { Fader } from "@/src/audio/Fader";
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

	/** From one place to the next, one walks. */
	placeOutMs: 1_200,
	placeInMs: 1_600,

	/** A fight falls on the player: what was playing is cut short, and the fight is there at once. */
	fightInMs: 250,
	beforeFightMs: 450,

	/** It dies away for as long as the last blow is shown, leaves the verdict to be heard alone, and the road comes back on tiptoe. */
	fightOutMs: 4_000,
	afterFightRestMs: 4_200,
	afterFightInMs: 3_500,

	/** For a sound which matters, the music steps back at once, and returns without being noticed. */
	stepBackMs: 160,
	comeBackMs: 1_400
} as const;

function isFight(piece: MusicPiece | null): boolean {
	return piece === MUSIC_PIECES.FIGHT || piece === MUSIC_PIECES.BOSS;
}

/** Plays the piece of the moment. The one left behind fades away, and goes on from there when it comes back. */
class Music {
	private readonly loops = new Map<MusicPiece, PieceLoop>();

	private wanted: MusicPiece | null = null;

	/** What is heard, fading or not. */
	private current: MusicPiece | null = null;

	private wait: ReturnType<typeof setTimeout> | null = null;

	/** Whether the last piece heard was a fight, whose end is given time. */
	private afterFight = false;

	private readonly presence = new Fader(0, () => this.applyVolume());

	/** What the sounds leave to the music. */
	private readonly room = new Fader(1, () => this.applyVolume());

	private roomLeft = 1;

	private roomTimer: ReturnType<typeof setTimeout> | null = null;

	public readonly want = (piece: MusicPiece | null): void => {
		if (this.wanted === piece) {
			return;
		}
		this.wanted = piece;
		this.stopWaiting();
		if (this.current === null) {
			this.startAfterSilence();
			return;
		}
		if (this.current === piece) {
			this.resume(this.current);
			return;
		}
		this.leave(this.current);
	};

	/** Leaves that share of its volume to the music while a sound is told, then gives it back. The most demanding sound wins. */
	public readonly makeRoom = (share: number, seconds: number): void => {
		this.roomLeft = Math.min(this.roomLeft, share);
		this.room.moveTo(this.roomLeft, MUSIC_TIMING.stepBackMs);
		clearTimeout(this.roomTimer ?? undefined);
		this.roomTimer = setTimeout(() => {
			this.roomLeft = 1;
			this.room.moveTo(1, MUSIC_TIMING.comeBackMs);
		}, seconds * 1000);
	};

	/** The ear hears ratios: squared, a steady hand sounds steady down to the end, instead of falling off a cliff there. */
	private applyVolume(): void {
		if (this.current) {
			this.loopOf(this.current).volume = MUSIC_VOLUME * this.presence.value ** 2 * this.room.value;
		}
	}

	/** Asked for again while it was fading away. The phone may have paused it meanwhile. */
	private resume(piece: MusicPiece): void {
		this.loopOf(piece).play()
			.catch((error: unknown) => console.warn("The music could not go on", error));
		this.presence.moveTo(1, MUSIC_TIMING.placeInMs);
	}

	private outMs(piece: MusicPiece): number {
		if (isFight(piece)) {
			return MUSIC_TIMING.fightOutMs;
		}
		return isFight(this.wanted) ? MUSIC_TIMING.beforeFightMs : MUSIC_TIMING.placeOutMs;
	}

	private inMs(piece: MusicPiece): number {
		if (isFight(piece)) {
			return MUSIC_TIMING.fightInMs;
		}
		return this.afterFight ? MUSIC_TIMING.afterFightInMs : MUSIC_TIMING.placeInMs;
	}

	private leave(piece: MusicPiece): void {
		this.presence.moveTo(0, this.outMs(piece), () => {
			this.silence(piece);
			this.current = null;
			this.afterFight = isFight(piece);
			if (this.afterFight) {
				this.startAfterSilence();
				return;
			}
			this.start();
		});
	}

	/** A place goes on where it was left; a fight is a new one every time. */
	private silence(piece: MusicPiece): void {
		const loop = this.loopOf(piece);
		if (isFight(piece)) {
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

	private startAfterSilence(): void {
		if (this.wanted === null) {
			return;
		}
		if (!this.afterFight) {
			this.startIn(MUSIC_TIMING.beforeFirstMs);
			return;
		}

		// The verdict may still be ringing, which Android would take for another app: nothing is asked.
		this.wait = setTimeout(() => {
			this.wait = null;
			this.start();
		}, isFight(this.wanted) ? 0 : MUSIC_TIMING.afterFightRestMs);
	}

	/** Out of silence, whatever plays on the phone is another app: the music waits for it to be done. */
	private startIn(delay: number): void {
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
		this.presence.set(0);
		this.presence.moveTo(1, this.inMs(piece));
		this.afterFight = false;
		await this.loopOf(piece).play();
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
}

export const music = new Music();
