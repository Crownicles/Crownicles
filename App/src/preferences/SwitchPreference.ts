import {
	DevicePreference, useDevicePreference
} from "@/src/preferences/DevicePreference";

const SWITCH = {
	ON: "on",
	OFF: "off"
} as const;
type Switch = typeof SWITCH[keyof typeof SWITCH];

/** Something the player may turn off on this device; on until they do. */
export class SwitchPreference {
	public readonly stored: DevicePreference<Switch>;

	public constructor(storageKey: string) {
		this.stored = new DevicePreference<Switch>(storageKey, Object.values(SWITCH), SWITCH.ON);
	}

	public readonly isOn = (): boolean => this.stored.getSnapshot() === SWITCH.ON;

	public readonly set = (on: boolean): void => this.stored.set(on ? SWITCH.ON : SWITCH.OFF);
}

export function useSwitchedOn(preference: SwitchPreference): boolean {
	return useDevicePreference(preference.stored) === SWITCH.ON;
}
