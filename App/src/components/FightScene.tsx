import {
	ReactNode, useEffect, useState
} from "react";
import {
	Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { currentExchange } from "@/src/display/FightExchange";
import { FightBubbles } from "@/src/components/FightBubbles";
import { FightTally } from "@/src/components/FightTally";
import { i18n } from "@/src/translations/i18n";

/** Room under which every event and the recap hold on one line: a small phone, or a long list of attacks. */
const ROOMY_SCENE_HEIGHT = 130;
const THINKING = {
	dots: 3, stepMs: 400
} as const;

const useStyles = createStyles(colors => ({

	/** Over the effects of the attacks, so that what they do stays readable while they cross the stage. */
	scene: {
		flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", gap: Theme.spacing.xs, paddingVertical: Theme.spacing.sm, overflow: "hidden", zIndex: 4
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
		<Text style={styles.title}>{i18n.t(ownTurn ? "app:battle.ready" : "app:battle.opening")}</Text>
		<Text style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text>
	</>;
}

type SceneProps = {
	records: FightLogRecord[];

	/** Whether the latest action has hit: what it does waits for the blow. */
	landed: boolean;

	/** Whether the latest action is still being told. */
	playing: boolean;

	/** The turn is being summed up, before the player's choice. */
	recapping: boolean;
	opponentName: string;
	ownTurn: boolean;
};

function SceneContent({
	records, landed, playing, recapping, opponentName, ownTurn, tight
}: SceneProps & { tight: boolean }): ReactNode {
	const exchange = currentExchange(records);
	if (exchange.length === 0) {
		return <SceneOpening ownTurn={ownTurn} />;
	}
	return recapping
		? <FightTally records={exchange} opponentName={opponentName} tight={tight} />
		: <FightBubbles records={exchange} landed={landed} playing={playing} opponentName={opponentName} tight={tight} />;
}

/**
 * What happens between the two fighters. A turn may chain several events (a blow, a state, a pet): each adds
 * its bubble to those before it. Before the player's choice, they give way for a moment to what the exchange cost each side, then come back
 * to be read while choosing. The whole fight stays a press away, in the journal.
 */
export function FightScene({
	opponentThinking, ...scene
}: SceneProps & { opponentThinking: boolean }): ReactNode {
	const styles = useStyles();
	const [height, setHeight] = useState(ROOMY_SCENE_HEIGHT);
	const tight = height < ROOMY_SCENE_HEIGHT;
	return <View style={[styles.scene, tight && styles.sceneTight]} accessibilityLiveRegion="polite" testID="fight-scene" onLayout={(event): void => setHeight(event.nativeEvent.layout.height)}>
		<SceneContent {...scene} tight={tight} />
		{opponentThinking ? <OpponentThinking /> : null}
	</View>;
}
