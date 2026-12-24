import {
	useEffect, useRef, useState
} from "react";
import { AppState } from "react-native";
import { music } from "@/src/audio/Music";
import {
	MusicPiece, pieceOfFight, pieceOfPlace
} from "@/src/audio/MusicPiece";
import { Sounds } from "@/src/audio/Sounds";
import { useDeathShown } from "@/src/components/useDeathShown";
import {
	musicPreference, useAudioOn
} from "@/src/preferences/AudioPreference";
import {
	FIGHT_EMPHASES, fightEmphasis
} from "@/src/display/FightExchange";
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

/** Everything has been shown: what is on screen is the result. */
function isFightDecided(fight: FightSnapshot): boolean {
	return fight.result !== null && (fight.logs.at(-1)?.sequence ?? 0) <= fight.playedSequence;
}

function isFightGoingOn(fight: FightSnapshot): boolean {
	return fight.visible && !fight.error && !isFightDecided(fight);
}

/** The blow being shown is the last one: the music dies away under its slow motion, and the result is announced in the silence. */
function isLastBlowFalling(fight: FightSnapshot): boolean {
	const shown = fight.logs.find(({ sequence }) => sequence > fight.playedSequence);
	return shown !== undefined && fightEmphasis(shown) === FIGHT_EMPHASES.KNOCKOUT;
}

/** Nothing is played before knowing where the character is, rather than the wrong piece. */
function usePlacePiece(): MusicPiece | null {
	const profile = usePlayerProfile();
	const report = useReportView();
	const dead = useDeathShown();
	if (dead) {
		return null;
	}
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
	if (!isFightGoingOn(fight)) {
		return place;
	}
	return isLastBlowFalling(fight) ? null : pieceOfFight(fight.introduction?.opponent.monsterId);
}

/** A fight is called by the drums, and its sounds are at hand until it is closed. */
function useFightSounds(): void {
	const { visible } = useFight();
	useEffect(() => {
		if (!visible) {
			return undefined;
		}
		Sounds.prepareFight();
		Sounds.play("rally");
		return Sounds.endFight;
	}, [visible]);
}

/** Heard when the character dies, not when the app is opened on one who is dead already. */
function useDeathSound(): void {
	const profile = usePlayerProfile();
	const dead = useDeathShown();
	const wasAlive = useRef(false);
	useEffect(() => {
		if (profile.status !== "ready") {
			return;
		}
		if (dead && wasAlive.current) {
			Sounds.play("defeat");
		}
		wasAlive.current = !dead;
	}, [dead, profile.status]);
}

/** The music follows the character, and ends with the session. */
export function GameAudio(): null {
	const piece = useMusicPiece();
	useFightSounds();
	useDeathSound();
	useEffect(() => Sounds.prepare(), []);
	useEffect(() => music.want(piece), [piece]);
	useEffect(() => (): void => music.want(null), []);
	return null;
}
