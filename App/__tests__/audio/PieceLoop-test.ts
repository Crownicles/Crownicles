import { createAudioPlayer } from "expo-audio";
import {
	LOOP_TIMING, PieceLoop
} from "@/src/audio/PieceLoop";

const BLOCKS = [
	{
		start: 0, end: 20, opening: true
	},
	{
		start: 25, end: 55, opening: false
	},
	{
		start: 60, end: 75, opening: false
	}
];

/** How late the voices of this phone are heard, in seconds. */
let phoneDelay: number = LOOP_TIMING.startDelaySeconds;

/** How long this phone takes to find a place in the file, in milliseconds. */
let seekMs = 0;

/** To the hundredth: a timer is a whole number of milliseconds. */
function heardAt(): number {
	return Math.round((Date.now() / 1000 + phoneDelay) * 100) / 100;
}

/** A voice whose time runs with the fake clock, unless the phone holds it back. */
class FakeVoice {
	public volume = 1;

	public starts: {
		at: number; from: number;
	}[] = [];

	private startedAt: number | null = null;

	private position = 0;

	public get currentTime(): number {
		return this.position + (this.startedAt === null ? 0 : Math.max(0, (Date.now() - this.startedAt) / 1000));
	}

	public get playing(): boolean {
		return this.startedAt !== null;
	}

	public readonly play = (): void => {
		this.starts.push({
			at: heardAt(), from: this.currentTime
		});
		this.position = this.currentTime;
		this.startedAt = Date.now() + phoneDelay * 1000;
	};

	public readonly pause = (): void => {
		this.position = this.currentTime;
		this.startedAt = null;
	};

	public readonly seekTo = (seconds: number): Promise<void> => {
		if (seekMs === 0) {
			this.position = seconds;
			return Promise.resolve();
		}
		return new Promise(resolve => {
			setTimeout(() => {
				this.position = seconds;
				resolve();
			}, seekMs);
		});
	};
}

describe("piece loop", () => {
	let voices: FakeVoice[];
	const heard = (): FakeVoice["starts"] => voices.flatMap(voice => voice.starts).sort((first, second) => first.at - second.at);

	beforeEach(() => {
		jest.useFakeTimers({ now: 0 });
		phoneDelay = LOOP_TIMING.startDelaySeconds;
		seekMs = 0;
		voices = [];
		jest.mocked(createAudioPlayer).mockImplementation(() => {
			const voice = new FakeVoice();
			voices.push(voice);
			return voice as unknown as ReturnType<typeof createAudioPlayer>;
		});
		jest.spyOn(Math, "random").mockReturnValue(0);
	});

	afterEach(() => {
		jest.restoreAllMocks();
		jest.useRealTimers();
	});

	it("starts from an opening, then each block on the beat where the last one ends", async () => {
		await new PieceLoop(1, BLOCKS).play();
		await jest.advanceTimersByTimeAsync(66_000);

		// A tenth of a second is what this phone needs to be heard: the beats are kept from there.
		expect(heard()).toEqual([
			{
				at: 0.1, from: 0
			},
			{
				at: 20.1, from: 25
			},
			{
				at: 50.1, from: 60
			},
			{
				at: 65.1, from: 0
			}
		]);
	});

	it("learns how late this phone is, and makes up for it from the second turn on", async () => {
		phoneDelay = 0.25;
		await new PieceLoop(1, BLOCKS).play();
		await jest.advanceTimersByTimeAsync(66_000);
		const [
			first,
			second,
			third
		] = heard().map(start => start.at);

		expect(second - first).toBeCloseTo(20.15, 1);
		expect(third - second).toBeCloseTo(30, 1);
	});

	it("lets the last chord ring, then hushes the voice before the next block of the file", async () => {
		await new PieceLoop(1, BLOCKS).play();
		await jest.advanceTimersByTimeAsync(21_000);
		expect(voices[0].playing).toBe(true);
		await jest.advanceTimersByTimeAsync(LOOP_TIMING.ringingSeconds * 1000);
		expect(voices[0].playing).toBe(false);
	});

	it("tells every block before one comes back, and never the same twice in a row", async () => {
		jest.mocked(Math.random).mockRestore();
		await new PieceLoop(1, BLOCKS).play();
		await jest.advanceTimersByTimeAsync(600_000);
		const order = heard().map(start => start.from);

		expect(new Set(order.slice(0, 3)).size).toBe(3);
		expect(order.some((from, index) => index > 0 && from === order[index - 1])).toBe(false);
	});

	it("goes on from where it was paused, still in time", async () => {
		const loop = new PieceLoop(1, BLOCKS);
		await loop.play();
		await jest.advanceTimersByTimeAsync(10_000);
		loop.pause();
		await jest.advanceTimersByTimeAsync(100_000);
		expect(heard()).toHaveLength(1);

		await loop.play();
		await jest.advanceTimersByTimeAsync(10_500);
		expect(heard().at(-1)).toEqual({
			at: 120.2, from: 25
		});
	});

	it("comes back to its opening once rewound", async () => {
		const loop = new PieceLoop(1, BLOCKS);
		await loop.play();
		await jest.advanceTimersByTimeAsync(30_000);
		loop.rewind();
		await loop.play();

		expect(heard().at(-1)?.from).toBe(0);
	});

	it("finishes its block, lets the last chord ring, and tells nothing more until it is asked again", async () => {
		const loop = new PieceLoop(1, BLOCKS);
		const done = jest.fn();
		await loop.play();
		await jest.advanceTimersByTimeAsync(5_000);
		loop.finish(done);

		await jest.advanceTimersByTimeAsync(16_000);
		expect(voices[0].playing).toBe(true);
		expect(done).not.toHaveBeenCalled();
		await jest.advanceTimersByTimeAsync(LOOP_TIMING.ringingSeconds * 1000);
		expect(voices[0].playing).toBe(false);
		expect(done).toHaveBeenCalledTimes(1);
		expect(heard()).toHaveLength(1);

		await loop.play();
		expect(heard().at(-1)?.from).toBe(0);
	});

	it("goes on after all when it is asked to before its last chord, not after", async () => {
		const loop = new PieceLoop(1, BLOCKS);
		const done = jest.fn();
		await loop.play();
		loop.finish(done);
		await jest.advanceTimersByTimeAsync(19_000);
		expect(loop.keepOn()).toBe(true);
		await jest.advanceTimersByTimeAsync(10_000);
		expect(heard()).toHaveLength(2);
		expect(done).not.toHaveBeenCalled();

		loop.finish(done);
		await jest.advanceTimersByTimeAsync(22_000);
		expect(loop.keepOn()).toBe(false);
		await jest.advanceTimersByTimeAsync(LOOP_TIMING.ringingSeconds * 1000);
		expect(done).toHaveBeenCalledTimes(1);
	});

	it("still ends when it was asked to while the phone was looking for its opening", async () => {
		seekMs = 300;
		const loop = new PieceLoop(1, BLOCKS);
		const done = jest.fn();
		const playing = loop.play();
		await jest.advanceTimersByTimeAsync(100);
		loop.finish(done);
		await jest.advanceTimersByTimeAsync(25_000);
		await playing;
		expect(done).toHaveBeenCalledTimes(1);
		expect(heard()).toHaveLength(1);
		expect(voices[0].playing).toBe(false);
	});

	it("stays silent when it was paused while the phone was looking for its opening, and can be played again", async () => {
		seekMs = 300;
		const loop = new PieceLoop(1, BLOCKS);
		const playing = loop.play();
		await jest.advanceTimersByTimeAsync(100);
		loop.pause();
		await jest.advanceTimersByTimeAsync(5_000);
		await playing;
		expect(heard()).toHaveLength(0);

		await loop.play();
		expect(voices[0].playing).toBe(true);
	});

	it("waits for a voice the phone held back instead of playing over it", async () => {
		await new PieceLoop(1, BLOCKS).play();
		await jest.advanceTimersByTimeAsync(5_000);
		voices[0].pause();
		await jest.advanceTimersByTimeAsync(14_000);
		expect(heard()).toHaveLength(1);
	});
});
