import { setAudioModeAsync } from "expo-audio";

let ready: Promise<void> | null = null;

/** The app is a guest on the phone: it follows the silent switch, never cuts another app and stops in the background. */
export function prepareAudioSession(): Promise<void> {
	ready ??= setAudioModeAsync({
		playsInSilentMode: false, interruptionMode: "mixWithOthers", shouldPlayInBackground: false
	});
	return ready;
}
