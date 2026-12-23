import {
	DevicePreference, useDevicePreference
} from "@/src/preferences/DevicePreference";

const AUDIO_SWITCH = {
	ON: "on",
	OFF: "off"
} as const;
type AudioSwitch = typeof AUDIO_SWITCH[keyof typeof AUDIO_SWITCH];

/** Something the app may play or not; a device setting, like the vibrations. */
class AudioPreference {
	public readonly stored: DevicePreference<AudioSwitch>;

	public constructor(storageKey: string) {
		this.stored = new DevicePreference<AudioSwitch>(storageKey, Object.values(AUDIO_SWITCH), AUDIO_SWITCH.ON);
	}

	public readonly isOn = (): boolean => this.stored.getSnapshot() === AUDIO_SWITCH.ON;

	public readonly set = (on: boolean): void => this.stored.set(on ? AUDIO_SWITCH.ON : AUDIO_SWITCH.OFF);
}

export const soundsPreference = new AudioPreference("sounds");
export const musicPreference = new AudioPreference("music");

export function useAudioOn(preference: AudioPreference): boolean {
	return useDevicePreference(preference.stored) === AUDIO_SWITCH.ON;
}
