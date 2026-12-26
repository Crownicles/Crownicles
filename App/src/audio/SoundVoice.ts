import {
	AudioPlayer, createAudioPlayer
} from "expo-audio";

/** One recording of a gesture in the file of its sound, in seconds; silence separates it from the next. */
export type Take = {
	start: number; end: number;
};

/** The silence between two takes is a quarter of a second: the player has that long to be stopped. */
const STOP_MARGIN_MS = 80;

/** Plays one sound, never the same take twice in a row. The next one is set in place ahead, so that it only has to start. */
export class SoundVoice {
	private readonly player: AudioPlayer;

	private next: number;

	private stopTimer: ReturnType<typeof setTimeout> | null = null;

	private inPlace: Promise<void>;

	public constructor(file: number, private readonly takes: readonly Take[]) {
		this.player = createAudioPlayer(file, { keepAudioSessionActive: true });
		this.next = Math.floor(Math.random() * takes.length);
		this.inPlace = this.setInPlace();
	}

	/** Heard again before its end, it is cut and starts over. The take may be chosen, when their order tells something. */
	public async play(volume: number, chosen?: number): Promise<void> {
		if (this.stopTimer) {
			this.moveOn();
		}
		if (chosen !== undefined && chosen !== this.next) {
			this.next = Math.min(chosen, this.takes.length - 1);
			this.inPlace = this.setInPlace();
		}
		await this.inPlace;
		const take = this.takes[this.next];
		this.player.volume = volume;
		this.player.play();
		this.stopTimer = setTimeout(() => this.moveOn(), (take.end - take.start) * 1000 + STOP_MARGIN_MS);
	}

	public release(): void {
		clearTimeout(this.stopTimer ?? undefined);
		this.player.remove();
	}

	private moveOn(): void {
		clearTimeout(this.stopTimer ?? undefined);
		this.stopTimer = null;
		this.player.pause();
		const others = this.takes.map((_, index) => index).filter(index => index !== this.next);
		this.next = others[Math.floor(Math.random() * others.length)] ?? this.next;
		this.inPlace = this.setInPlace();
	}

	/** Should it fail, the take is only heard from elsewhere in the file: better than never being heard again. */
	private setInPlace(): Promise<void> {
		return this.player.seekTo(this.takes[this.next].start, 0, 0).catch(() => undefined);
	}
}
