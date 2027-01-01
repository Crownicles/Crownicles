import {
	ReactNode, useEffect, useRef, useState
} from "react";
import {
	AccessibilityInfo, Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { fightStoriesPreference } from "@/src/preferences/FightPreference";
import { useSwitchedOn } from "@/src/preferences/SwitchPreference";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { isOwnMove } from "@/src/display/FightExchange";
import { spokenBlow } from "@/src/display/FightSpeech";
import { useLargeText } from "@/src/design/useLargeText";
import { FightBubbles } from "@/src/components/FightBubbles";
import { i18n } from "@/src/translations/i18n";

/** In large text the cards grow: the scene leaves them its spare room, and keeps the latest blows or the two lines of the first turn. */
const LARGE_TEXT_SCENE_HEIGHT = 96;
const THINKING = {
	dots: 3, stepMs: 400
} as const;

const useStyles = createStyles(colors => ({

	/** Over the effects of the attacks, so that what they do stays readable while they cross the stage. */
	scene: {
		flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", gap: Theme.spacing.xs, paddingVertical: Theme.spacing.xs, overflow: "hidden", zIndex: 4
	},
	sceneScrolled: {
		flexGrow: 1, flexShrink: 0, flexBasis: "auto", minHeight: LARGE_TEXT_SCENE_HEIGHT
	},
	title: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.sectionHeader, lineHeight: 21, color: colors.ink, textAlign: "center"
	},
	hint: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted, textAlign: "center"
	},
	thinking: {
		flexDirection: "row", gap: 6, paddingVertical: Theme.spacing.xs
	},
	thinkingDot: {
		width: 7, height: 7, borderRadius: 4, backgroundColor: colors.faint
	},
	thinkingDotDim: { opacity: 0.3 }
}));

/** Three dots while the opponent picks its action, the way a messenger shows someone typing. */
function OpponentThinking(): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [lit, setLit] = useState(0);
	useEffect(() => {
		if (still) {
			return undefined;
		}
		const step = setInterval(() => setLit(dot => (dot + 1) % THINKING.dots), THINKING.stepMs);
		return (): void => clearInterval(step);
	}, [still]);
	return <View style={styles.thinking} accessibilityLiveRegion="polite" accessible accessibilityLabel={i18n.t("app:arena.waiting")} testID="fight-scene-thinking">
		{Array.from({ length: THINKING.dots }, (_, dot) => <View key={dot} style={[styles.thinkingDot, !still && dot !== lit && styles.thinkingDotDim]} />)}
	</View>;
}

function SceneOpening({
	ownTurn, resumed
}: {
	ownTurn: boolean; resumed: boolean;
}): ReactNode {
	const styles = useStyles();
	return <>
		{resumed ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.hint}>{i18n.t("app:battle.resumed")}</Text> : null}
		{resumed && !ownTurn ? null : <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.title} accessibilityLiveRegion="polite">{i18n.t(ownTurn ? "app:battle.ready" : "app:battle.opening")}</Text>}
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text>
	</>;
}

type SceneProps = {
	records: FightLogRecord[];

	/** Whether the app took the fight up on its way. */
	resumed: boolean;

	/** Whether the latest action has hit: what it does waits for the blow. */
	landed: boolean;

	/** Whether the latest action is still being told. */
	playing: boolean;
	opponentName: string;
	ownTurn: boolean;
};

function SceneContent({
	records, resumed, landed, playing, opponentName, ownTurn
}: SceneProps): ReactNode {
	const styles = useStyles();
	if (records.length === 0) {
		return <SceneOpening ownTurn={ownTurn} resumed={resumed} />;
	}

	// The opponent may have struck first: the hint is still new to a player who has not played yet.
	const firstTurn = ownTurn && !playing && !records.some(isOwnMove);
	return <>
		<FightBubbles records={records} resumed={resumed} landed={landed} opponentName={opponentName} ownTurn={ownTurn} />
		{firstTurn ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text> : null}
	</>;
}

/** Says each event as it lands, once: read as it changes, the scene would be told whole at every blow. */
function useSpokenBlows({
	records, landed, opponentName
}: Pick<SceneProps, "records" | "landed" | "opponentName">): void {
	const latest = records.at(-1);
	const said = useRef<number | null>(null);
	const told = useSwitchedOn(fightStoriesPreference);
	useEffect(() => {
		if (!latest || !landed || said.current === latest.sequence) {
			return;
		}
		said.current = latest.sequence;
		AccessibilityInfo.announceForAccessibilityWithOptions(spokenBlow(latest, opponentName, told), { queue: true });
	}, [
		latest,
		landed,
		opponentName,
		told
	]);
}

/**
 * What happens between the two fighters. A turn may chain several events (a blow, a state, a pet): each adds
 * its bubble to the thread of the fight, which the player may go back up. The journal keeps the figures in full.
 */
export function FightScene({
	opponentThinking, ...scene
}: SceneProps & { opponentThinking: boolean }): ReactNode {
	const styles = useStyles();
	const large = useLargeText();
	useSpokenBlows(scene);
	return <View style={[styles.scene, large && styles.sceneScrolled]} testID="fight-scene">
		<SceneContent {...scene} />
		{opponentThinking ? <OpponentThinking /> : null}
	</View>;
}
