import {
	createContext, ReactNode, useContext
} from "react";
import {
	Pressable, Text, View, useWindowDimensions
} from "react-native";
import {
	BookOpen, Clock3
} from "@/src/design/FightIcons";
import { useSecondsLeft } from "@/src/collectors/CollectorPrompt";
import { fighterDisplayName } from "@/src/display/Fight";
import { blowSide } from "@/src/display/FightExchange";
import { fightCue } from "@/src/display/FightMotion";
import { joinFacts } from "@/src/display/Facts";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import type { FightIntroduction } from "ws-packets/src/objects/Fight";
import type { FightSnapshot } from "@/src/store/FightStore";
import type { FightPlayback } from "@/src/store/useFightPlayback";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	header: {
		flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 4, paddingBottom: 8
	},
	headerBody: {
		flex: 1, minWidth: 0
	},
	eyebrow: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	title: {
		fontFamily: Theme.fonts.extraBold, fontSize: 22, lineHeight: 28, color: colors.ink
	},
	journal: {
		width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: Theme.pillRadius
	},
	journalPressed: { backgroundColor: colors.wash },
	clock: {
		flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 7, paddingHorizontal: Theme.spacing.md, borderRadius: Theme.pillRadius, backgroundColor: colors.selection
	},
	clockUrgent: { backgroundColor: colors.red },
	clockText: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.bodySmall, color: colors.selectionInk, fontVariant: ["tabular-nums"]
	},
	compactHeader: {
		paddingTop: 0, paddingBottom: 6
	}
}));

/**
 * Vertical budget of the battle screen, which never scrolls: header, both fighter cards, the scene
 * between them and up to three rows of actions. Below this the dense layout is required for the actions to stay
 * fully visible, whatever the device and its safe areas.
 */
const ROOMY_BATTLE_HEIGHT = 700;
const BattleHeightContext = createContext<number | null>(null);

export function BattleHeightProvider({
	height, children
}: {
	height: number | null; children: ReactNode;
}): ReactNode {
	return <BattleHeightContext.Provider value={height}>{children}</BattleHeightContext.Provider>;
}

export function useCompactFight(): boolean {
	const measured = useContext(BattleHeightContext);
	const window = useWindowDimensions().height;
	return (measured ?? window) < ROOMY_BATTLE_HEIGHT;
}

/** The space kept on both sides of the battle, which the result crosses to draw its line from edge to edge. */
export const BATTLE_INSET = {
	ROOMY: Theme.spacing.xl, COMPACT: 12
} as const;

export function useBattleInset(): number {
	return useCompactFight() ? BATTLE_INSET.COMPACT : BATTLE_INSET.ROOMY;
}

const URGENT_REMAINING_SECONDS = 10;

/** The time left to act, in red once it runs out. */
function TurnTimer({ endTime }: { endTime: number }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const secondsLeft = useSecondsLeft(endTime);
	return <View style={[styles.clock, secondsLeft <= URGENT_REMAINING_SECONDS && styles.clockUrgent]}>
		<Clock3 size={14} color={colors.selectionInk} />
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.clockText}>{i18n.t("app:battle.seconds", { seconds: secondsLeft })}</Text>
	</View>;
}

export const FIGHT_PHASES = {
	FINISHED: "finished", ERROR: "unavailable", PLAYING: "resolving", SELF: "yourTurn", OPPONENT: "opponentTurn"
} as const;
export type FightPhase = typeof FIGHT_PHASES[keyof typeof FIGHT_PHASES];
export type FightNavigation = {
	onClose: () => void; onJournal: () => void;
};

/** The kind of fight, as its header names it: a friendly fight also says the level its fighters are brought down to. */
function fightKind(introduction: FightIntroduction | null): string {
	if (introduction?.opponent.monsterId) {
		return i18n.t("app:battle.encounter");
	}
	if (!introduction?.friendly) {
		return i18n.t("app:battle.duel");
	}
	return introduction.levelCap === undefined
		? i18n.t("app:battle.friendly")
		: i18n.t("app:battle.friendlyLevelCap", { levelCap: introduction.levelCap });
}

type HeaderProps = {
	fight: FightSnapshot;
	playback: FightPlayback;
	phase: FightPhase;
	endTime?: number;
	onJournal?: () => void;
};

function JournalButton({ onPress }: { onPress: () => void }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <Pressable accessibilityRole="button" accessibilityLabel={i18n.t("app:arena.log")} onPress={onPress} style={({ pressed }) => [styles.journal, pressed && styles.journalPressed]}>
		<BookOpen size={20} color={colors.muted} />
	</Pressable>;
}

/** While an action plays, who is doing what to whom; otherwise, whose turn it is. */
function headerTitle({
	fight, playback, phase
}: Pick<HeaderProps, "fight" | "playback" | "phase">): string {
	if (!playback.record || phase !== FIGHT_PHASES.PLAYING) {
		return i18n.t(`app:battle.${phase}`);
	}
	const cue = fightCue(playback.record.entry);
	const side = blowSide(cue);
	const attacks = cue.target !== side;
	if (side === "self") {
		return i18n.t(attacks ? "app:battle.acting.selfAttacks" : "app:battle.acting.selfActs");
	}
	const name = fight.introduction ? fighterDisplayName(fight.introduction.opponent) : i18n.t("app:arena.opponent");
	return i18n.t(attacks ? "app:battle.acting.opponentAttacks" : "app:battle.acting.opponentActs", { name });
}

/** Next to the journal and a long countdown, the kind of fight shrinks rather than lose its end. */
const SMALLEST_EYEBROW_SCALE = 0.75;

/** Whose turn it is, how far the fight has gone, and the time left when it is up to the player. */
export function FightHeader({
	fight, playback, phase, endTime, onJournal
}: HeaderProps): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	const { status } = playback;
	const turn = status
		? i18n.t("app:arena.turn", {
			turn: status.numberOfTurn, max: status.maxNumberOfTurn
		})
		: null;
	return <View style={[styles.header, compact && styles.compactHeader]}>
		<View style={styles.headerBody}>
			<Text
				maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE}
				style={styles.eyebrow}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={SMALLEST_EYEBROW_SCALE}
			>{joinFacts([turn, fightKind(fight.introduction)])}</Text>
			<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.title} numberOfLines={1}>{headerTitle({
				fight, playback, phase
			})}</Text>
		</View>
		{onJournal ? <JournalButton onPress={onJournal} /> : null}
		{endTime === undefined ? null : <TurnTimer endTime={endTime} />}
	</View>;
}
