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
	/** Most sessions are a short visit, left in peace: the music of the places only comes to who stays. */
	beforePlacesMs: 120_000,

	/** It rises for so long that nobody can tell when it began. */
	placeInMs: 15_000,

	/** Away for less than this, the player is still on the same visit. */
	sameVisitMs: 60_000,

	/** Just turned on in the settings, it has to be heard, or the switch would seem broken. */
	turnedOnInMs: 1_600,

	/** Out of silence, the sound of the press which led here is left to end before other apps are listened to. */
	settleMs: 1_000,

	/** Another app is playing: come back to see later, and sooner for a fight, which does not last. */
	otherAudioMs: 30_000,
	otherAudioFightMs: 4_000,

	/** Between the last chord of a place and the first notes of the next. */
	betweenPlacesMs: 3_000,

	/** Asked to stop: only long enough not to click. */
	stopMs: 250,

	/** A fight falls on the player: what was playing is cut short, and the fight is there at once. */
	fightInMs: 250,
	beforeFightMs: 450,

	/** It dies away for as long as the last blow is shown, and leaves the verdict to be heard alone. */
	fightOutMs: 4_000,
	afterFightRestMs: 4_200,

	/** For a sound which matters, the music steps back at once, and returns without being noticed. */
	stepBackMs: 160,
	comeBackMs: 1_400
} as const;

/** What the silence follows, which says how long it lasts and whether another app may be what is heard in it. */
const SILENCES = {
	NOTHING: "nothing",
	PLACE: "place",
	FIGHT: "fight"
} as const;
type Silence = typeof SILENCES[keyof typeof SILENCES];

const RESTS: Record<Silence, number> = {
	[SILENCES.NOTHING]: MUSIC_TIMING.settleMs,
	[SILENCES.PLACE]: MUSIC_TIMING.betweenPlacesMs,
	[SILENCES.FIGHT]: MUSIC_TIMING.afterFightRestMs
};

function isFight(piece: MusicPiece | null): boolean {
	return piece === MUSIC_PIECES.FIGHT || piece === MUSIC_PIECES.BOSS;
}

/**
 * Plays the piece of the moment. The places come late and softly, and change at the end of what is being told; the fights are
 * there at once. A piece cut short goes on from there when it comes back.
 */
export class Music {
	private readonly loops = new Map<MusicPiece, PieceLoop>();

	private wanted: MusicPiece | null = null;

	/** What is heard, fading or not. */
	private current: MusicPiece | null = null;

	/** The place heard is telling its last block. */
	private ending = false;

	private wait: ReturnType<typeof setTimeout> | null = null;

	private silenceAfter: Silence = SILENCES.NOTHING;

	/** When the visit began, from which the places wait for their turn. */
	private visitStart = 0;

	private leftAt: number | null = null;

	/** The player has just turned the music on. */
	private turnedOn = false;

	private readonly presence = new Fader(0, () => this.applyVolume());

	/** What the sounds leave to the music. */
	private readonly room = new Fader(1, () => this.applyVolume());

	private roomLeft = 1;

	private roomTimer: ReturnType<typeof setTimeout> | null = null;

	/** The game is opened: the places wait from here on. */
	public readonly startVisit = (): void => {
		this.visitStart = Date.now();
		this.leftAt = null;
	};

	/** The app is no longer on screen. */
	public readonly pauseVisit = (): void => {
		this.leftAt = Date.now();
		this.stop();
	};

	/** Back on screen: a glance elsewhere does not make it another visit. */
	public readonly resumeVisit = (): void => {
		if (this.leftAt !== null && Date.now() - this.leftAt >= MUSIC_TIMING.sameVisitMs) {
			this.startVisit();
		}
		this.leftAt = null;
	};

	/** Turned on by the player, it does not wait for its time. */
	public readonly turnOn = (): void => {
		this.visitStart = 0;
		this.turnedOn = true;
	};

	/** Silence, now. */
	public readonly stop = (): void => {
		this.wanted = null;
		this.stopWaiting();
		if (this.current === null) {
			this.silenceAfter = SILENCES.NOTHING;
			return;
		}
		this.leave(this.current, MUSIC_TIMING.stopMs, SILENCES.NOTHING);
	};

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
		if (isFight(this.current)) {
			this.leave(this.current, MUSIC_TIMING.fightOutMs, SILENCES.FIGHT);
			return;
		}
		if (isFight(piece)) {
			this.leave(this.current, MUSIC_TIMING.beforeFightMs, SILENCES.PLACE);
			return;
		}
		this.finish(this.current);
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

	/** Asked for again while it was leaving. The phone may have paused it meanwhile. */
	private resume(piece: MusicPiece): void {
		const loop = this.loopOf(piece);
		if (this.ending && !loop.keepOn()) {
			// Its last chord rings already: it comes back after it, as any other place would.
			return;
		}
		this.ending = false;
		loop.play()
			.catch((error: unknown) => console.warn("The music could not go on", error));
		this.presence.moveTo(1, this.inMs(piece));
	}

	private inMs(piece: MusicPiece): number {
		if (isFight(piece)) {
			return MUSIC_TIMING.fightInMs;
		}
		return this.turnedOn ? MUSIC_TIMING.turnedOnInMs : MUSIC_TIMING.placeInMs;
	}

	/** One place gives way to another at the end of what it is telling, never in the middle of it. */
	private finish(piece: MusicPiece): void {
		if (this.ending) {
			return;
		}
		this.ending = true;
		this.loopOf(piece).finish(() => this.fallSilent(SILENCES.PLACE));
	}

	private leave(piece: MusicPiece, fadeMs: number, after: Silence): void {
		this.presence.moveTo(0, fadeMs, () => {
			this.silence(piece);
			this.fallSilent(after);
		});
	}

	private fallSilent(after: Silence): void {
		this.current = null;
		this.ending = false;
		this.silenceAfter = after;
		this.stopWaiting();
		this.startAfterSilence();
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

		// What rings after a piece of ours is ours, which Android would take for another app: nothing is asked.
		const ours = this.silenceAfter !== SILENCES.NOTHING;
		if (isFight(this.wanted)) {
			this.startUnless(!ours);
			return;
		}
		const rest = RESTS[this.silenceAfter];
		const turn = this.visitStart + MUSIC_TIMING.beforePlacesMs - Date.now();
		this.waitFor(Math.max(rest, turn), () => this.startUnless(!ours || turn > rest));
	}

	private waitFor(delay: number, act: () => void): void {
		this.wait = setTimeout(() => {
			this.wait = null;
			act();
		}, delay);
	}

	/** Out of silence, whatever plays on the phone is another app: the music waits for it to be done. */
	private startUnless(mayBeCovered: boolean): void {
		if (mayBeCovered && isOtherAudioPlaying()) {
			// The silence is no longer ours: it will have to be listened to again, wherever the player goes.
			this.silenceAfter = SILENCES.NOTHING;
			this.waitFor(isFight(this.wanted) ? MUSIC_TIMING.otherAudioFightMs : MUSIC_TIMING.otherAudioMs, () => this.startUnless(true));
			return;
		}
		this.start();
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
		this.turnedOn = false;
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
