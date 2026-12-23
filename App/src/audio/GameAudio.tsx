import {
	useEffect, useState
} from "react";
import { AppState } from "react-native";
import { music } from "@/src/audio/Music";
import { Sounds } from "@/src/audio/Sounds";
import {
	musicPreference, useAudioOn
} from "@/src/preferences/AudioPreference";
import { useFight } from "@/src/store/FightStore";

function useAppInBackground(): boolean {
	const [inBackground, setInBackground] = useState(AppState.currentState === "background");
	useEffect(() => {
		const subscription = AppState.addEventListener("change", state => setInBackground(state === "background"));
		return (): void => subscription.remove();
	}, []);
	return inBackground;
}

/** Music for the road, none in a fight, where the blows are heard alone; it ends with the session. */
export function GameAudio(): null {
	const fighting = useFight().visible;
	const inBackground = useAppInBackground();
	const musicOn = useAudioOn(musicPreference);
	const wanted = musicOn && !fighting && !inBackground;
	useEffect(() => Sounds.prepare(), []);
	useEffect(() => music.want(wanted), [wanted]);
	useEffect(() => (): void => music.want(false), []);
	return null;
}
