import { createAudioPlayer } from "expo-audio";
import { Sounds } from "@/src/audio/Sounds";
import { soundsPreference } from "@/src/preferences/AudioPreference";

async function settle(): Promise<void> {
	await new Promise(resolve => setImmediate(resolve));
}

describe("sounds", () => {
	afterEach(() => soundsPreference.set(true));

	it("stays silent once the player turned the sounds off", async () => {
		soundsPreference.set(false);

		Sounds.prepare();
		Sounds.play("press");
		await settle();

		expect(createAudioPlayer).not.toHaveBeenCalled();
	});

	it("plays a sound from its start, with the same player every time", async () => {
		Sounds.play("press");
		await settle();
		Sounds.play("press");
		await settle();

		expect(createAudioPlayer).toHaveBeenCalledTimes(1);
		const player = jest.mocked(createAudioPlayer).mock.results[0].value;
		expect(player.seekTo).toHaveBeenNthCalledWith(2, 0);
		expect(player.play).toHaveBeenCalledTimes(2);
	});

	it("holds nothing up when a sound cannot be read", async () => {
		jest.mocked(createAudioPlayer).mockImplementationOnce(() => {
			throw new Error("no audio");
		});

		expect(() => Sounds.play("tab")).not.toThrow();
		await settle();
	});
});
