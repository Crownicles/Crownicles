import { createAudioPlayer } from "expo-audio";
import {
	music, MUSIC_TIMING
} from "@/src/audio/Music";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";

jest.mock("@/src/audio/OtherAudio", () => ({ isOtherAudioPlaying: jest.fn(() => false) }));

type FakePlayer = {
	volume: number; currentTime: number; play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock;
};

/** In the order the pieces were first asked for: a piece keeps its player for the whole session. */
const players: FakePlayer[] = [];
const FADED = MUSIC_TIMING.placeOutMs + MUSIC_TIMING.placeInMs;

/** The time for a fight to die away, its verdict to be heard, and the place to come back. */
const FIGHT_LEFT = MUSIC_TIMING.fightOutMs + MUSIC_TIMING.afterFightRestMs + MUSIC_TIMING.afterFightInMs;

async function hear(piece: Parameters<typeof music.want>[0]): Promise<void> {
	music.want(piece);
	await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs + FADED * 2);
}

describe("music", () => {
	beforeAll(() => {
		jest.mocked(createAudioPlayer).mockImplementation(() => {
			const player: FakePlayer = {
				volume: 1, currentTime: 0, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(() => Promise.resolve())
			};
			players.push(player);
			return player as unknown as ReturnType<typeof createAudioPlayer>;
		});
	});

	beforeEach(() => {
		jest.useFakeTimers();
		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
	});

	afterEach(async () => {
		await hear(null);
		jest.useRealTimers();
	});

	it("never plays over another app, and comes once that one is done", async () => {
		jest.mocked(isOtherAudioPlaying).mockReturnValue(true);
		music.want("road");
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs + MUSIC_TIMING.otherAudioMs);
		expect(players).toHaveLength(0);

		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.otherAudioMs + FADED);
		expect(players[0].play).toHaveBeenCalledTimes(1);
		expect(players[0].volume).toBeGreaterThan(0);
	});

	it("changes piece with the place, one after the other, and goes on where it was left", async () => {
		await hear("road");
		const seeks = players[0].seekTo.mock.calls.length;

		music.want("city");
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.placeOutMs / 2);
		expect(players).toHaveLength(1);
		await jest.advanceTimersByTimeAsync(FADED * 2);
		expect(players[0].pause).toHaveBeenCalled();
		expect(players[1].play).toHaveBeenCalledTimes(1);

		await hear("road");
		expect(players[1].pause).toHaveBeenCalled();
		expect(players[0].volume).toBeGreaterThan(0);
		expect(players[0].seekTo).toHaveBeenCalledTimes(seeks);
	});

	it("keeps a piece asked for again while it was fading", async () => {
		await hear("road");
		const volume = players[0].volume;
		players[0].pause.mockClear();

		music.want("city");
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.placeOutMs / 2);
		expect(players[0].volume).toBeLessThan(volume);
		await hear("road");

		expect(players[0].volume).toBe(volume);
		expect(players[0].pause).not.toHaveBeenCalled();
	});

	it("does not start when it was turned off while waiting", async () => {
		music.want("fight");
		await hear(null);
		expect(players).toHaveLength(2);
	});

	it("steps back for a sound, the most demanding one winning, then takes its place again", async () => {
		await hear("road");
		const volume = players[0].volume;

		music.makeRoom(0.3, 1);
		music.makeRoom(0.6, 1);
		await jest.advanceTimersByTimeAsync(900);
		expect(players[0].volume).toBeCloseTo(volume * 0.3);

		await jest.advanceTimersByTimeAsync(1_000 + MUSIC_TIMING.comeBackMs);
		expect(players[0].volume).toBeCloseTo(volume);
	});

	it("dies away slowly at the end of a fight, and leaves the verdict alone before the place comes back", async () => {
		await hear("road");
		await hear("fight");
		const fight = players.at(-1) as FakePlayer;
		const full = fight.volume;
		players[0].play.mockClear();

		music.want(null);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fightOutMs / 2);
		expect(fight.volume).toBeGreaterThan(0);
		expect(fight.volume).toBeLessThan(full);

		music.want("road");
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fightOutMs / 2 + MUSIC_TIMING.afterFightRestMs / 2);
		expect(fight.volume).toBe(0);
		expect(players[0].play).not.toHaveBeenCalled();

		await jest.advanceTimersByTimeAsync(FIGHT_LEFT);
		expect(players[0].play).toHaveBeenCalledTimes(1);
		expect(players[0].volume).toBeGreaterThan(0);
	});
});
