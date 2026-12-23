import {
	useEffect, useState
} from "react";
import { AppState } from "react-native";
import { music } from "@/src/audio/Music";
import {
	MUSIC_PIECES, MusicPiece, pieceOfPlace
} from "@/src/audio/MusicPiece";
import { Sounds } from "@/src/audio/Sounds";
import {
	musicPreference, useAudioOn
} from "@/src/preferences/AudioPreference";
import {
	FightSnapshot, useFight
} from "@/src/store/FightStore";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { useReportView } from "@/src/store/useReportActions";

function useAppInBackground(): boolean {
	const [inBackground, setInBackground] = useState(AppState.currentState === "background");
	useEffect(() => {
		const subscription = AppState.addEventListener("change", state => setInBackground(state === "background"));
		return (): void => subscription.remove();
	}, []);
	return inBackground;
}

/** The last blow has been shown: what is on screen is the result, which has its own sound. */
function isFightDecided(fight: FightSnapshot): boolean {
	return fight.result !== null && (fight.logs.at(-1)?.sequence ?? 0) <= fight.playedSequence;
}

/** Nothing is played before knowing where the character is, rather than the wrong piece. */
function usePlacePiece(): MusicPiece | null {
	const profile = usePlayerProfile();
	const report = useReportView();
	if (profile.status !== "ready" || report.status !== "ready") {
		return null;
	}
	return pieceOfPlace({
		inCity: report.data.city !== undefined, isOnPveIsland: profile.data.isOnPveIsland, mapTypeId: profile.data.mapTypeId
	});
}

function useMusicPiece(): MusicPiece | null {
	const place = usePlacePiece();
	const fight = useFight();
	const inBackground = useAppInBackground();
	const musicOn = useAudioOn(musicPreference);
	if (!musicOn || inBackground) {
		return null;
	}
	if (fight.visible) {
		return isFightDecided(fight) || fight.error ? null : MUSIC_PIECES.FIGHT;
	}
	return place;
}

/** The music follows the character, and ends with the session. */
export function GameAudio(): null {
	const piece = useMusicPiece();
	useEffect(() => Sounds.prepare(), []);
	useEffect(() => music.want(piece), [piece]);
	useEffect(() => (): void => music.want(null), []);
	return null;
}
