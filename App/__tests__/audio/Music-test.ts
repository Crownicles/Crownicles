import { createAudioPlayer } from "expo-audio";
import {
	music, MUSIC_TIMING
} from "@/src/audio/Music";
import { isOtherAudioPlaying } from "@/src/audio/OtherAudio";

jest.mock("@/src/audio/OtherAudio", () => ({ isOtherAudioPlaying: jest.fn(() => false) }));

const player = {
	volume: 1, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), addListener: jest.fn()
};

function finishPiece(): void {
	const [, listener] = player.addListener.mock.calls[0];
	listener({ didJustFinish: true });
}

describe("music", () => {
	beforeAll(() => {
		jest.mocked(createAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof createAudioPlayer>);
	});

	beforeEach(() => {
		jest.useFakeTimers();
		player.play.mockClear();
		player.pause.mockClear();
		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
	});

	afterEach(async () => {
		music.want(false);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fadeMs * 2);
		if (player.addListener.mock.calls.length > 0) {
			finishPiece();
		}
		jest.useRealTimers();
	});

	it("leaves a silence before the piece, and another before it comes back", async () => {
		music.want(true);
		expect(player.play).not.toHaveBeenCalled();
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs);
		expect(player.play).toHaveBeenCalledTimes(1);

		finishPiece();
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.betweenTwoMs - 1);
		expect(player.play).toHaveBeenCalledTimes(1);
		await jest.advanceTimersByTimeAsync(1);
		expect(player.play).toHaveBeenCalledTimes(2);
	});

	it("never plays over another app, and comes once that one is done", async () => {
		jest.mocked(isOtherAudioPlaying).mockReturnValue(true);
		music.want(true);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs + MUSIC_TIMING.otherAudioMs);
		expect(player.play).not.toHaveBeenCalled();

		jest.mocked(isOtherAudioPlaying).mockReturnValue(false);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.otherAudioMs);
		expect(player.play).toHaveBeenCalledTimes(1);
	});

	it("fades away for a fight, then goes on where it was", async () => {
		music.want(true);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs);
		const seeks = player.seekTo.mock.calls.length;
		const volume = player.volume;

		music.want(false);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fadeMs / 2);
		expect(player.volume).toBeLessThan(volume);
		expect(player.pause).not.toHaveBeenCalled();
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fadeMs);
		expect(player.pause).toHaveBeenCalledTimes(1);

		music.want(true);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.fadeMs * 2);
		expect(player.volume).toBe(volume);
		expect(player.seekTo).toHaveBeenCalledTimes(seeks);
	});

	it("does not start when it was turned off while waiting", async () => {
		music.want(true);
		music.want(false);
		await jest.advanceTimersByTimeAsync(MUSIC_TIMING.beforeFirstMs * 2);
		expect(player.play).not.toHaveBeenCalled();
	});
});
