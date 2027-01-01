import {
	AudioPlayer, createAudioPlayer
} from "expo-audio";

/** A part of a piece told from its first bar to its last chord, which then rings alone in the file; in seconds. */
export type PieceBlock = {
	start: number;
	end: number;

	/** Whether the piece may be entered here, when its place is reached. */
	opening: boolean;
};

export const LOOP_TIMING = {
	/** The next voice is set in place ahead, so that it only has to start on the beat. */
	prepareSeconds: 2,

	/** How long the last chord rings, before the silence which separates it from the next block of the file. */
	ringingSeconds: 4,

	/** A player is heard a little after it is asked to play: how much, before it was measured on this phone. */
	startDelaySeconds: 0.1,

	/** Beyond this, what was measured is the phone being busy, not the delay of its players. */
	longestDelaySeconds: 0.3,

	/** The time both voices need to run before they are compared. */
	measureSeconds: 1
} as const;

function pickOne(choices: readonly number[]): number {
	return choices[Math.floor(Math.random() * choices.length)] ?? 0;
}

/**
 * A piece without end nor fixed order: two voices take turns, each starting its block under the last chord of the other.
 * Blocks are drawn like cards: all of them are heard before one comes back, and never the same twice in a row.
 */
export class PieceLoop {
	private readonly voices: AudioPlayer[] = [];

	private active = 0;

	private block: number | null = null;

	private next = 0;

	private deck: number[] = [];

	private turnTimer: ReturnType<typeof setTimeout> | null = null;

	private hushTimer: ReturnType<typeof setTimeout> | null = null;

	private measureTimer: ReturnType<typeof setTimeout> | null = null;

	private startDelay: number = LOOP_TIMING.startDelaySeconds;

	private loudness = 0;

	/** Changes each time the piece is played or paused: a phone slow to find its opening may answer too late. */
	private order = 0;

	/** What to do once the last chord has rung, when the piece is not to go on after its block. */
	private onOver: (() => void) | null = null;

	public constructor(private readonly file: number, private readonly blocks: readonly PieceBlock[]) {}

	public get volume(): number {
		return this.loudness;
	}

	public set volume(volume: number) {
		this.loudness = volume;
		for (const voice of this.voices) {
			voice.volume = volume;
		}
	}

	/** Goes on from where it was paused, or from one of its openings the first time. */
	public async play(): Promise<void> {
		this.order++;
		const { order } = this;
		if (this.block === null) {
			this.block = pickOne(this.blocks.flatMap((block, index) => block.opening ? [index] : []));
			this.deck = this.blocks.map((_, index) => index).filter(index => index !== this.block);
			await this.voice(this.active).seekTo(this.blocks[this.block].start);
			if (this.order !== order) {
				return;
			}
		}
		this.voice(this.active).play();
		if (this.onOver) {
			this.awaitEnd();
			return;
		}
		this.awaitTurn();
	}

	/** Plays its block to the last chord, lets it ring, then is over: the next time, it will be told from an opening. */
	public finish(done: () => void): void {
		this.onOver = done;
		this.awaitEnd();
	}

	/** Goes on after all, unless its last chord is ringing already. */
	public keepOn(): boolean {
		if (this.onOver === null || this.secondsLeft() <= 0) {
			return false;
		}
		this.onOver = null;
		this.awaitTurn();
		return true;
	}

	public pause(): void {
		this.order++;
		this.stopTimers();
		this.onOver = null;
		for (const voice of this.voices) {
			voice.pause();
		}
	}

	/** The next time, it will be told from an opening again. */
	public rewind(): void {
		this.pause();
		this.block = null;
	}

	private voice(index: number): AudioPlayer {
		const known = this.voices[index];
		if (known) {
			return known;
		}
		const voice = createAudioPlayer(this.file, { keepAudioSessionActive: true });
		voice.volume = this.loudness;
		this.voices[index] = voice;
		return voice;
	}

	private draw(): number {
		if (this.deck.length === 0) {
			this.deck = this.blocks.map((_, index) => index);
		}
		const others = this.deck.filter(index => index !== this.block);
		const drawn = pickOne(others.length > 0 ? others : this.deck);
		this.deck = this.deck.filter(index => index !== drawn);
		return drawn;
	}

	private stopTimers(): void {
		clearTimeout(this.turnTimer ?? undefined);
		clearTimeout(this.hushTimer ?? undefined);
		clearTimeout(this.measureTimer ?? undefined);
	}

	private secondsLeft(): number {
		return this.blocks[this.block ?? 0].end - this.voice(this.active).currentTime;
	}

	private after(seconds: number, act: () => void): void {
		clearTimeout(this.turnTimer ?? undefined);
		this.turnTimer = setTimeout(act, Math.max(seconds, 0) * 1000);
	}

	private awaitTurn(): void {
		this.after(this.secondsLeft() - LOOP_TIMING.prepareSeconds, () => {
			// The phone may have held the music back meanwhile: what counts is where the voice really is.
			if (this.secondsLeft() > LOOP_TIMING.prepareSeconds * 1.5) {
				this.awaitTurn();
				return;
			}
			this.next = this.draw();
			const voice = this.voice(1 - this.active);
			voice.pause();
			voice.seekTo(this.blocks[this.next].start).catch((error: unknown) => console.warn("The music could not prepare its next block", error));
			this.after(this.secondsLeft() - this.startDelay, () => this.turn());
		});
	}

	private awaitEnd(): void {
		this.after(this.secondsLeft() + LOOP_TIMING.ringingSeconds, () => {
			// As for a turn: the phone may have held the voice back.
			if (this.secondsLeft() > 0) {
				this.awaitEnd();
				return;
			}
			const done = this.onOver;
			this.rewind();
			done?.();
		});
	}

	/** Compares how far each voice went past the beat they share: the next turn makes up for the difference. */
	private measure(ringingPastBeat: number): void {
		const startedPastBeat = this.voice(this.active).currentTime - this.blocks[this.block ?? 0].start;
		const delay = this.startDelay + ringingPastBeat - startedPastBeat;
		if (delay >= 0 && delay <= LOOP_TIMING.longestDelaySeconds) {
			this.startDelay = delay;
		}
	}

	private turn(): void {
		const ringing = this.voice(this.active);
		const beat = this.blocks[this.block ?? 0].end;
		this.active = 1 - this.active;
		this.block = this.next;
		this.voice(this.active).play();
		this.measureTimer = setTimeout(() => this.measure(ringing.currentTime - beat), LOOP_TIMING.measureSeconds * 1000);
		this.hushTimer = setTimeout(() => ringing.pause(), LOOP_TIMING.ringingSeconds * 1000);
		this.awaitTurn();
	}
}
