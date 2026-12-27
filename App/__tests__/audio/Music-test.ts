import { createAudioPlayer } from "expo-audio";
import blocks from "../../assets/audio/music/blocks.json";
import {
	Music, MUSIC_TIMING
} from "@/src/audio/Music";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";
import { LOOP_TIMING } from "@/src/audio/PieceLoop";

jest.mock("@/src/audio/OtherAudio", () => ({ isOtherAudioPlaying: jest.fn(() => false) }));

/** The chance is held still: every piece begins with its first block, the last chord of which has rung by then. */
const ROAD_TOLD_MS = (blocks.road[0].end + LOOP_TIMING.ringingSeconds) * 1000;

/** The timers of the game are set one after the other: a little is lost between them. */
const MARGIN_MS = 500;

/** A voice whose time runs with the clock. */
class FakeVoice {
	public volume = 1;

	private position = 0;

	private since: number | null = null;

	public get currentTime(): number {
		return this.position + (this.since === null ? 0 : (Date.now() - this.since) / 1000);
	}

	public get heard(): boolean {
		return this.since !== null && this.volume > 0;
	}

	public readonly play = jest.fn((): void => {
		this.position = this.currentTime;
		this.since = Date.now();
	});

	public readonly pause = jest.fn((): void => {
		this.position = this.currentTime;
		this.since = null;
	});

	public readonly seekTo = jest.fn((seconds: number): Promise<void> => {
		this.position = seconds;
		return Promise.resolve();
	});
}

describe("music", () => {
	/** In the order the pieces were first heard, as long as none of them goes past its first block. */
	let voices: FakeVoice[];
	let music: Music;
	const pass = (ms: number): Promise<void> => jest.advanceTimersByTimeAsync(ms);

	/** A visit long enough for the music of the road to be there, in full. */
	async function hearRoad(): Promise<number> {
		music.want("road");
		await pass(MUSIC_TIMING.beforePlacesMs + MUSIC_TIMING.placeInMs + MARGIN_MS);
		return voices[0].volume;
	}

	/** What is left of the first block of the road, once it is there in full. */
	const ROAD_LEFT_MS = ROAD_TOLD_MS - MUSIC_TIMING.placeInMs;

	beforeEach(() => {
		jest.useFakeTimers({ now: 1_000_000_000 });
		jest.spyOn(Math, "random").mockReturnValue(0);
		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
		voices = [];
		jest.mocked(createAudioPlayer).mockImplementation(() => {
			const voice = new FakeVoice();
			voices.push(voice);
			return voice as unknown as ReturnType<typeof createAudioPlayer>;
		});
		music = new Music();
		music.startVisit();
	});

	afterEach(() => {
		jest.clearAllTimers();
		jest.mocked(Math.random).mockRestore();
		jest.useRealTimers();
	});

	it("leaves a short visit in peace, then rises slowly", async () => {
		music.want("road");
		await pass(MUSIC_TIMING.beforePlacesMs - MARGIN_MS);
		expect(voices).toHaveLength(0);

		await pass(MARGIN_MS + MUSIC_TIMING.placeInMs / 2);
		const half = voices[0].volume;
		await pass(MUSIC_TIMING.placeInMs / 2 + MARGIN_MS);
		expect(half).toBeGreaterThan(0);
		expect(half).toBeLessThan(voices[0].volume / 2);
	});

	it("does not wait longer for having changed place meanwhile, and only tells the last one", async () => {
		music.want("road");
		await pass(MUSIC_TIMING.beforePlacesMs - 10_000);
		music.want("city");
		await pass(10_000 + MARGIN_MS);
		expect(voices).toHaveLength(1);
		expect(voices[0].heard).toBe(true);
	});

	it("never plays over another app, and comes once that one is done", async () => {
		jest.mocked(isOtherAudioPlaying).mockReturnValue(true);
		music.want("road");
		await pass(MUSIC_TIMING.beforePlacesMs + MUSIC_TIMING.otherAudioMs);
		expect(voices).toHaveLength(0);

		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
		await pass(MUSIC_TIMING.otherAudioMs + MARGIN_MS);
		expect(voices[0].heard).toBe(true);
	});

	it("still listens for another app after a change of place, when that app began after a fight", async () => {
		music.want("fight");
		await pass(MARGIN_MS);
		music.want("road");
		await pass(MUSIC_TIMING.fightOutMs + MUSIC_TIMING.afterFightRestMs);
		jest.mocked(isOtherAudioPlaying).mockReturnValue(true);
		await pass(MUSIC_TIMING.beforePlacesMs);
		music.want("city");
		await pass(MUSIC_TIMING.otherAudioMs * 2);
		expect(voices).toHaveLength(1);

		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
		await pass(MUSIC_TIMING.otherAudioMs + MARGIN_MS);
		expect(voices[1].heard).toBe(true);
	});

	it("ends what it is telling before another place, after a silence, and only for the last one asked", async () => {
		const full = await hearRoad();
		music.want("forest");
		music.want("city");
		await pass(ROAD_LEFT_MS - LOOP_TIMING.ringingSeconds * 1000);
		expect(voices[0].volume).toBe(full);

		await pass(LOOP_TIMING.ringingSeconds * 1000 + MARGIN_MS);
		expect(voices[0].heard).toBe(false);
		expect(voices).toHaveLength(1);

		await pass(MUSIC_TIMING.betweenPlacesMs + MARGIN_MS);
		expect(voices).toHaveLength(2);
		expect(voices[1].heard).toBe(true);
		expect(voices[1].volume).toBeLessThan(full / 2);
	});

	it("does not notice a place left and found again before the end of what it was telling", async () => {
		const full = await hearRoad();
		music.want("city");
		await pass(5_000);
		music.want("road");
		await pass(ROAD_LEFT_MS);

		// The second voice is the next block of the same piece.
		expect(voices).toHaveLength(2);
		expect(voices[1].heard).toBe(true);
		expect(voices[1].volume).toBe(full);
	});

	it("calls a fight at once, however short the visit, and leaves the place silent after it", async () => {
		music.want("road");
		await pass(5_000);
		music.want("fight");
		await pass(MUSIC_TIMING.fightInMs + MARGIN_MS);
		expect(voices[0].heard).toBe(true);

		music.want("road");
		await pass(MUSIC_TIMING.fightOutMs + MUSIC_TIMING.afterFightRestMs + MARGIN_MS);
		expect(voices[0].heard).toBe(false);
		expect(voices).toHaveLength(1);

		await pass(MUSIC_TIMING.beforePlacesMs);
		expect(voices).toHaveLength(2);
	});

	it("cuts a place short for a fight, and takes it up again softly where it was, after the verdict", async () => {
		await hearRoad();
		music.want("fight");
		await pass(MUSIC_TIMING.beforeFightMs + MUSIC_TIMING.fightInMs + MARGIN_MS);
		expect(voices[0].heard).toBe(false);
		expect(voices[1].heard).toBe(true);
		const full = voices[1].volume;

		music.want(null);
		await pass(MUSIC_TIMING.fightOutMs / 2);
		expect(voices[1].heard).toBe(true);
		expect(voices[1].volume).toBeLessThan(full);

		music.want("road");
		await pass(MUSIC_TIMING.fightOutMs + MUSIC_TIMING.afterFightRestMs / 2);
		expect(voices.some(voice => voice.heard)).toBe(false);
		await pass(MUSIC_TIMING.afterFightRestMs);
		expect(voices[0].heard).toBe(true);
		expect(voices[0].volume).toBeLessThan(full / 2);
		expect(voices[0].seekTo).toHaveBeenCalledTimes(1);
	});

	it("comes back in full when the place is found again while it was giving way to a fight", async () => {
		const full = await hearRoad();
		music.want("city");
		await pass(1_000);
		music.want("fight");
		await pass(MUSIC_TIMING.beforeFightMs / 2);
		music.want("road");
		await pass(MUSIC_TIMING.placeInMs);
		expect(voices).toHaveLength(1);
		expect(voices[0].volume).toBe(full);
	});

	it("stops at once, even while it was ending a place", async () => {
		await hearRoad();
		music.want("city");
		await pass(1_000);
		music.stop();
		await pass(MUSIC_TIMING.stopMs + MARGIN_MS);
		expect(voices[0].heard).toBe(false);
		await pass(MUSIC_TIMING.beforePlacesMs);
		expect(voices).toHaveLength(1);
	});

	it("goes on with the visit after a glance elsewhere, and begins another after a long absence", async () => {
		await hearRoad();
		music.pauseVisit();
		await pass(MUSIC_TIMING.sameVisitMs / 2);
		music.resumeVisit();
		music.want("road");
		await pass(MUSIC_TIMING.settleMs + MARGIN_MS);
		expect(voices[0].heard).toBe(true);

		music.pauseVisit();
		await pass(MUSIC_TIMING.sameVisitMs);
		music.resumeVisit();
		music.want("road");
		await pass(MUSIC_TIMING.beforePlacesMs - MARGIN_MS);
		expect(voices[0].heard).toBe(false);
		await pass(MARGIN_MS * 2);
		expect(voices[0].heard).toBe(true);
	});

	it("is heard right away when the player turns it on", async () => {
		music.turnOn();
		music.want("road");
		await pass(MUSIC_TIMING.settleMs + MUSIC_TIMING.turnedOnInMs + MARGIN_MS);
		const volume = voices[0].volume;
		await pass(5_000);
		expect(voices[0].volume).toBe(volume);
		expect(voices[0].heard).toBe(true);
	});

	it("steps back for a sound, the most demanding one winning, then takes its place again", async () => {
		const volume = await hearRoad();
		music.makeRoom(0.3, 1);
		music.makeRoom(0.6, 1);
		await pass(900);
		expect(voices[0].volume).toBeCloseTo(volume * 0.3);

		await pass(1_000 + MUSIC_TIMING.comeBackMs);
		expect(voices[0].volume).toBeCloseTo(volume);
	});
});
