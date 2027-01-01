import { requireOptionalNativeModule } from "expo";

type OtherAudioModule = { isPlaying: () => boolean };

const nativeModule = requireOptionalNativeModule<OtherAudioModule>("OtherAudio");

/** Whether the player already listens to something else. Android counts the app itself: ask while it is silent. */
export function isOtherAudioPlaying(): boolean {
	return nativeModule?.isPlaying() ?? false;
}
