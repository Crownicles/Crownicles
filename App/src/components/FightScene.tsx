import {
	ReactNode, useEffect, useRef, useState
} from "react";
import {
	AccessibilityInfo, Platform, Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	currentExchange, isMinorEvent
} from "@/src/display/FightExchange";
import { spokenBlow } from "@/src/display/FightSpeech";
import { useLargeText } from "@/src/design/useLargeText";
import { FightBubbles } from "@/src/components/FightBubbles";
import { i18n } from "@/src/translations/i18n";

/** Room under which every event holds on one line: a small phone, or a long list of attacks. */
const ROOMY_SCENE_HEIGHT = 130;

/** Height of a blow on its two lines, and of a minor event, gap included: fighters in an altered state leave less room for them. */
const BLOW_ROOM = 43;
const MINOR_ROOM = 33;

/** Whether the exchange must hold on one line per event, rather than push its first blows out of sight. */
export function needsOneLineEvents(records: FightLogRecord[], height: number): boolean {
	const room = currentExchange(records).reduce((total, record) => total + (isMinorEvent(record) ? MINOR_ROOM : BLOW_ROOM), 0);
	return height < Math.max(ROOMY_SCENE_HEIGHT, room);
}

/** In large text the cards grow: the scene leaves them its spare room, and keeps the latest blows or the two lines of the first turn. */
const LARGE_TEXT_SCENE_HEIGHT = 96;
const THINKING = {
	dots: 3, stepMs: 400
} as const;

const useStyles = createStyles(colors => ({

	/** Over the effects of the attacks, so that what they do stays readable while they cross the stage. */
	scene: {
		flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", gap: Theme.spacing.xs, paddingVertical: Theme.spacing.sm, overflow: "hidden", zIndex: 4
	},
	sceneScrolled: {
		flexGrow: 1, flexShrink: 0, flexBasis: "auto", minHeight: LARGE_TEXT_SCENE_HEIGHT
	},
	sceneTight: { paddingVertical: 3 },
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
	return <View style={styles.thinking} accessible accessibilityLabel={i18n.t("app:arena.waiting")} testID="fight-scene-thinking">
		{Array.from({ length: THINKING.dots }, (_, dot) => <View key={dot} style={[styles.thinkingDot, !still && dot !== lit && styles.thinkingDotDim]} />)}
	</View>;
}

function SceneOpening({ ownTurn }: { ownTurn: boolean }): ReactNode {
	const styles = useStyles();
	return <>
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.title}>{i18n.t(ownTurn ? "app:battle.ready" : "app:battle.opening")}</Text>
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text>
	</>;
}

type SceneProps = {
	records: FightLogRecord[];

	/** Whether the latest action has hit: what it does waits for the blow. */
	landed: boolean;

	/** Whether the latest action is still being told. */
	playing: boolean;
	opponentName: string;
	ownTurn: boolean;
};

function SceneContent({
	records, landed, playing, opponentName, ownTurn, tight
}: SceneProps & { tight: boolean }): ReactNode {
	const styles = useStyles();
	const exchange = currentExchange(records);
	if (exchange.length === 0) {
		return <SceneOpening ownTurn={ownTurn} />;
	}

	// The opponent may have struck first: the hint is still new to a player who has not played yet.
	const firstTurn = ownTurn && !playing && !records.some(record => record.entry.fighter.isSelf && !isMinorEvent(record));
	return <>
		<FightBubbles records={exchange} landed={landed} playing={playing} opponentName={opponentName} tight={tight} />
		{firstTurn ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text> : null}
	</>;
}

/** Says each event as it lands. Android reads the scene as it changes; VoiceOver has to be told. */
function useSpokenBlows({
	records, landed, opponentName
}: Pick<SceneProps, "records" | "landed" | "opponentName">): void {
	const latest = records.at(-1);
	const said = useRef<number | null>(null);
	useEffect(() => {
		if (Platform.OS !== "ios" || !latest || !landed || said.current === latest.sequence) {
			return;
		}
		said.current = latest.sequence;
		AccessibilityInfo.announceForAccessibilityWithOptions(spokenBlow(latest, opponentName), { queue: true });
	}, [
		latest,
		landed,
		opponentName
	]);
}

/**
 * What happens between the two fighters. A turn may chain several events (a blow, a state, a pet): each adds
 * its bubble to those before it. They stay to be read while the player chooses. The whole fight stays a press away, in the journal.
 */
export function FightScene({
	opponentThinking, ...scene
}: SceneProps & { opponentThinking: boolean }): ReactNode {
	const styles = useStyles();
	const [height, setHeight] = useState<number>();
	const large = useLargeText();
	const tight = height !== undefined && needsOneLineEvents(scene.records, height);
	useSpokenBlows(scene);
	return <View style={[
		styles.scene,
		large && styles.sceneScrolled,
		tight && styles.sceneTight
	]} accessibilityLiveRegion="polite" testID="fight-scene" onLayout={(event): void => setHeight(event.nativeEvent.layout.height)}>
		<SceneContent {...scene} tight={tight} />
		{opponentThinking ? <OpponentThinking /> : null}
	</View>;
}
