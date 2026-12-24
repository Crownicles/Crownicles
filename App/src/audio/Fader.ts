const TICK_MS = 40;

/** A hand on a slider, between 0 and 1: it always moves at the same pace, so that half the way takes half the time. */
export class Fader {
	private timer: ReturnType<typeof setInterval> | null = null;

	public constructor(private level: number, private readonly onMove: () => void) {}

	public get value(): number {
		return this.level;
	}

	/** Jumps there at once. */
	public set(level: number): void {
		this.stop();
		this.level = level;
		this.onMove();
	}

	public moveTo(target: number, fullTravelMs: number, done?: () => void): void {
		this.stop();
		const step = TICK_MS / fullTravelMs;
		this.timer = setInterval(() => {
			const left = target - this.level;
			if (Math.abs(left) > step) {
				this.level += Math.sign(left) * step;
				this.onMove();
				return;
			}
			this.set(target);
			done?.();
		}, TICK_MS);
	}

	private stop(): void {
		if (this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
	}
}
