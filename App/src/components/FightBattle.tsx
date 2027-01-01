import {
	ReactNode, useEffect, useEffectEvent, useRef, useState
} from "react";
import {
	ActivityIndicator, ScrollView, ScrollViewInstance, Text, View, useWindowDimensions
} from "react-native";
import { CircleAlert } from "@/src/design/FightIcons";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	FightEnd, FightIntroduction
} from "ws-packets/src/objects/Fight";
import {
	Button, ButtonRow, Note
} from "@/src/design/Primitives";
import {
	ActionBanner, QuestionSheet
} from "@/src/design/Sections";
import { useLargeText } from "@/src/design/useLargeText";
import { SheetScrollView } from "@/src/design/BottomSheet";
import { Theme } from "@/src/design/Theme";
import {
	FightActions, FightActionsWaiting
} from "@/src/collectors/FightActionCollector";
import {
	FightSnapshot, FightLogRecord
} from "@/src/store/FightStore";
import { FightLog } from "@/src/components/FightDetails";
import { FightResult } from "@/src/components/FightResult";
import { FightStage } from "@/src/components/FightStage";
import {
	BATTLE_INSET, FIGHT_PHASES, BattleHeightProvider, FightHeader, FightNavigation, FightPhase, useBattleInset, useCompactFight
} from "@/src/components/FightControls";
import { FightScene } from "@/src/components/FightScene";
import {
	FightPlayback, useFightPlayback
} from "@/src/store/useFightPlayback";
import { fighterDisplayName } from "@/src/display/Fight";
import { leadsBackToArena } from "@/src/display/FightWayOut";
import { i18n } from "@/src/translations/i18n";
import { useFightSpeed } from "@/src/store/useFightSpeed";
import { FightSpeed } from "@/src/display/FightMotion";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	content: {
		flex: 1, width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: BATTLE_INSET.ROOMY, paddingBottom: 12, overflow: "hidden"
	},
	body: {
		flex: 1, minHeight: 0
	},
	scrolledBody: { flexGrow: 1 },
	actions: {
		flexShrink: 0, paddingTop: Theme.spacing.md
	},
	activitySubtitle: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	journal: { maxHeight: 480 },
	resultScroll: {
		flex: 1, minHeight: 0
	},
	resultActions: {
		flexShrink: 0, gap: Theme.spacing.xs, paddingTop: Theme.spacing.md
	},
	loading: {
		flex: 1, alignItems: "center", justifyContent: "center", gap: 14
	},
	compactContent: {
		paddingHorizontal: BATTLE_INSET.COMPACT, paddingBottom: 8
	}
}));

type FightLiveProps = {
	fight: FightSnapshot;
	collector?: ReactionCollectorCreation;
	onChoose: (index: number) => void;
	submitting: boolean;
	onClose: () => void;

	/** Once the last blow has been seen, and the result stands in its place. */
	onTold?: () => void;
};
type FightContentProps = FightLiveProps & {
	playback: FightPlayback; navigation: FightNavigation; speed: FightSpeed;
};

function fightPhase(props: FightLiveProps, playback: FightPlayback): FightPhase {
	if (props.fight.error) {
		return FIGHT_PHASES.ERROR;
	}
	if (playback.record || props.submitting) {
		return FIGHT_PHASES.PLAYING;
	}
	if (props.fight.result) {
		return FIGHT_PHASES.FINISHED;
	}
	return props.collector ? FIGHT_PHASES.SELF : FIGHT_PHASES.OPPONENT;
}

/**
 * The battle holds on one screen, its texts growing no further than the frame can follow. Where a small phone still lacks room in
 * large text, it scrolls rather than let the attacks cover the fighter, and
 * comes down to the attacks when it is up to the player.
 */
function BattleBody({
	ownTurn, children
}: {
	ownTurn: boolean; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const large = useLargeText();
	const scroll = useRef<ScrollViewInstance>(null);
	useEffect(() => {
		if (large && ownTurn) {
			scroll.current?.scrollToEnd({ animated: true });
		}
	}, [large, ownTurn]);
	return large
		? <ScrollView ref={scroll} style={styles.body} contentContainerStyle={styles.scrolledBody} testID="fight-scroll">{children}</ScrollView>
		: <View style={styles.body}>{children}</View>;
}

function FightTurn({
	fight, playback, collector, onChoose, submitting, speed
}: FightContentProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const status = playback.status;
	if (!status) {
		return <View style={styles.loading}><ActivityIndicator color={colors.muted} /><Text style={styles.activitySubtitle}>{i18n.t("app:battle.preparing")}</Text></View>;
	}
	const pending = submitting || Boolean(playback.record);
	const [self, opponent] = status.activeFighter.isSelf
		? [status.activeFighter, status.defendingFighter]
		: [status.defendingFighter, status.activeFighter];
	return <BattleBody ownTurn={Boolean(collector) && !pending}>
		<FightStage
			status={status}
			introduction={fight.introduction}
			record={playback.record}
			onImpact={playback.impact}
			onComplete={playback.finishMotion}
			reducedMotion={playback.reducedMotion}
			speed={speed}
		>
			<FightScene
				records={playback.logs}
				resumed={fight.resumed}
				landed={playback.landed}
				playing={Boolean(playback.record)}
				opponentName={fighterDisplayName(opponent)}
				ownTurn={Boolean(collector) && !pending}
				opponentThinking={!collector && !pending && !fight.result}
			/>
		</FightStage>
		<View style={styles.actions}>
			{collector
				? <FightActions key={collector.id} collector={collector} breath={self.stats.breath} onChoose={onChoose} submitting={pending} />
				: <FightActionsWaiting actions={fight.introduction?.initiatorActions ?? []} />}
		</View>
	</BattleBody>;
}

/** A boss leads back to the report, a friendly fight to the profile it was asked from, any other duel to the arena. */
function closeLabel(introduction: FightIntroduction | null): string {
	if (introduction?.opponent.monsterId) {
		return i18n.t("app:adventure.continueReport");
	}
	return i18n.t(leadsBackToArena(introduction) ? "app:battle.returnToArena" : "app:common.back");
}

function FightFailure({
	fight, navigation
}: FightContentProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.loading}><CircleAlert size={38} color={colors.muted} /><Note>{i18n.t(`app:arena.errors.${fight.error}`)}</Note><Button onPress={navigation.onClose}>{closeLabel(fight.introduction)}</Button></View>;
}

function FinishedFight({
	fight, navigation, result
}: FightContentProps & { result: FightEnd }): ReactNode {
	const styles = useStyles();

	const inset = useBattleInset();

	// A boss leaves long rewards behind: they scroll, and the way out stays in reach under them.
	return <View style={styles.body}>
		<ScrollView style={[styles.resultScroll, { marginHorizontal: -inset }]} contentContainerStyle={{ paddingHorizontal: inset }} testID="fight-result-scroll"><FightResult result={result} reward={fight.reward} monsterReward={fight.monsterReward} friendly={Boolean(fight.introduction?.friendly)} /></ScrollView>
		<View style={styles.resultActions}>
			<ActionBanner label={closeLabel(fight.introduction)} onPress={navigation.onClose} />
			<ButtonRow><Button onPress={navigation.onJournal}>{i18n.t("app:arena.log")}</Button></ButtonRow>
		</View>
	</View>;
}

function FightContent(props: FightContentProps): ReactNode {
	const {
		fight, playback
	} = props;
	if (fight.error) {
		return <FightFailure {...props} />;
	}
	if (!fight.result || playback.record) {
		return <FightTurn {...props} />;
	}
	return <FinishedFight {...props} result={fight.result} />;
}

function FightJournal({
	entries, resumed, onClose
}: {
	entries: FightLogRecord[]; resumed: boolean; onClose: () => void;
}): ReactNode {
	const styles = useStyles();
	const { height } = useWindowDimensions();
	return <QuestionSheet
		caption={i18n.t("app:arena.eyebrow")}
		title={i18n.t("app:arena.log")}
		onClose={onClose}
	><SheetScrollView startAtEnd style={[styles.journal, { maxHeight: height * 0.6 }]} testID="fight-journal-scroll">{resumed ? <Note>{i18n.t("app:battle.resumed")}</Note> : null}{resumed && entries.length === 0 ? null : <FightLog entries={entries} />}</SheetScrollView></QuestionSheet>;
}

/** Measures the room the battle really has, so the layout adapts to the device instead of guessing. */
function BattleFrame({
	height, onHeight, children
}: {
	height: number | null; onHeight: (height: number) => void; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	return <View testID="fight-frame" style={[styles.content, compact && styles.compactContent]} onLayout={(event): void => {
		const measured = event.nativeEvent.layout.height;
		if (measured > 0 && measured !== height) {
			onHeight(measured);
		}
	}}>{children}</View>;
}

export function FightLiveView(props: FightLiveProps): ReactNode {
	const speedSetting = useFightSpeed();
	const [journal, setJournal] = useState(false);
	const [height, setHeight] = useState<number | null>(null);

	// Reading the journal must not let the live feed run ahead and skip an action.
	const playback = useFightPlayback(props.fight, {
		speed: speedSetting.speed, paused: journal
	});
	const navigation = {
		onClose: props.onClose, onJournal: (): void => setJournal(true)
	};
	const phase = fightPhase(props, playback);
	const told = useEffectEvent(() => props.onTold?.());
	useEffect(() => {
		if (phase === FIGHT_PHASES.FINISHED) {
			told();
		}
	}, [phase]);
	return <BattleHeightProvider height={height}>
		<BattleFrame height={height} onHeight={setHeight}>
			{/* The result opens on its own heading. */}
			{phase === FIGHT_PHASES.FINISHED
				? null
				: <FightHeader
					fight={props.fight}
					playback={playback}
					phase={phase}
					{...playback.logs.length > 0 && !props.fight.result ? { onJournal: navigation.onJournal } : {}}
					{...phase === FIGHT_PHASES.SELF && props.collector ? { endTime: props.collector.endTime } : {}}
				/>}
			<FightContent {...props} playback={playback} navigation={navigation} speed={speedSetting.speed} />
			{journal ? <FightJournal entries={playback.logs} resumed={props.fight.resumed} onClose={(): void => setJournal(false)} /> : null}
		</BattleFrame>
	</BattleHeightProvider>;
}
