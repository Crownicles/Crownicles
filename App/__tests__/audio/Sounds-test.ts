import { createAudioPlayer } from "expo-audio";
import takes from "../../assets/audio/takes.json";
import { music } from "@/src/audio/Music";
import { Sounds } from "@/src/audio/Sounds";
import { soundsPreference } from "@/src/preferences/AudioPreference";

/** Longer than any sound: the voices are stopped, and what follows is no echo. */
const LATER_MS = 5_000;

type FakePlayer = {
	play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock; volume: number;
};

function lastPlayer(): FakePlayer {
	return jest.mocked(createAudioPlayer).mock.results.at(-1)?.value;
}

describe("sounds", () => {
	beforeEach(() => jest.useFakeTimers());

	afterEach(async () => {
		await jest.advanceTimersByTimeAsync(LATER_MS);
		jest.useRealTimers();
		soundsPreference.set(true);
	});

	it("stays silent once the player turned the sounds off", async () => {
		soundsPreference.set(false);

		Sounds.prepare();
		Sounds.play("press");
		await jest.advanceTimersByTimeAsync(LATER_MS);

		expect(createAudioPlayer).not.toHaveBeenCalled();
	});

	it("never plays the same take twice in a row, with one player for all of them", async () => {
		const created = jest.mocked(createAudioPlayer).mock.calls.length;
		for (let press = 0; press < 12; press++) {
			Sounds.play("press");
			await jest.advanceTimersByTimeAsync(LATER_MS);
		}

		expect(jest.mocked(createAudioPlayer).mock.calls.length).toBe(created + 1);
		const starts = lastPlayer().seekTo.mock.calls.map(([start]) => start);
		expect(starts).toHaveLength(13);
		expect(starts.every((start, index) => start !== starts[index - 1])).toBe(true);
		expect(starts.every(start => takes.press.some(take => take.start === start))).toBe(true);
		expect(lastPlayer().play).toHaveBeenCalledTimes(12);
	});

	it("plays the take it is asked for when their order tells something", async () => {
		for (const take of [
			2,
			0,
			3
		]) {
			Sounds.playTake("caressWag", take);
			await jest.advanceTimersByTimeAsync(LATER_MS);
			expect(lastPlayer().seekTo.mock.calls.at(-2)?.[0]).toBe(takes.caressWag[take].start);
		}
	});

	it("stops at the end of its take, before the next one of the file is heard", async () => {
		Sounds.play("notch");
		await jest.advanceTimersByTimeAsync(0);
		expect(lastPlayer().pause).not.toHaveBeenCalled();

		await jest.advanceTimersByTimeAsync(500);
		expect(lastPlayer().pause).toHaveBeenCalledTimes(1);
	});

	it("is heard once when two parts of a screen ask for it together", async () => {
		Sounds.play("page");
		Sounds.play("page");
		await jest.advanceTimersByTimeAsync(0);

		expect(lastPlayer().play).toHaveBeenCalledTimes(1);
	});

	it("asks the music for room when it tells something, not for a mere press", async () => {
		const makeRoom = jest.spyOn(music, "makeRoom");

		Sounds.play("press");
		await jest.advanceTimersByTimeAsync(0);
		expect(makeRoom).not.toHaveBeenCalled();

		Sounds.play("celebration");
		await jest.advanceTimersByTimeAsync(0);
		expect(makeRoom).toHaveBeenCalledTimes(1);
	});

	it("lets a tune end before another one begins, and does not hold the smaller sounds back", async () => {
		// The simulated clock goes back at each test: this one starts well after the tunes of the others.
		jest.setSystemTime(Date.now() + 60_000);
		Sounds.play("foundMythical");
		await jest.advanceTimersByTimeAsync(LATER_MS / 5);
		const mythical = lastPlayer();

		Sounds.play("celebration");
		Sounds.play("foundMythical");
		await jest.advanceTimersByTimeAsync(0);
		expect(lastPlayer()).toBe(mythical);
		expect(mythical.play).toHaveBeenCalledTimes(1);

		Sounds.play("locked");
		await jest.advanceTimersByTimeAsync(LATER_MS * 2);
		expect(lastPlayer()).not.toBe(mythical);

		Sounds.play("foundMythical");
		await jest.advanceTimersByTimeAsync(LATER_MS * 2);
		expect(mythical.play).toHaveBeenCalledTimes(2);
	});

	it("puts the sounds of a fight away once it is over", async () => {
		Sounds.play("blade");
		await jest.advanceTimersByTimeAsync(0);
		const blade = lastPlayer();

		Sounds.endFight();

		expect(blade.remove).toHaveBeenCalledTimes(1);
	});

	it("holds nothing up when a sound cannot be read", async () => {
		jest.mocked(createAudioPlayer).mockImplementationOnce(() => {
			throw new Error("no audio");
		});

		expect(() => Sounds.play("tab")).not.toThrow();
		await jest.advanceTimersByTimeAsync(0);
	});
});
