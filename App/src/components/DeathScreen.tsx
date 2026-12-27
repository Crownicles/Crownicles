import {
	ReactNode, useCallback, useEffect, useRef, useState
} from "react";
import {
	Animated, Easing, View
} from "react-native";
import { useRouter } from "expo-router";
import { PlayerUtilityRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { PLAYER_UTILITY_DATA_KINDS } from "ws-packets/src/fromServer/collectors";
import { PlayerUtilityOutcome } from "ws-packets/src/objects/PlayerUtility";
import { AppIcons } from "@/src/AppIcons";
import { useCollectors } from "@/src/collectors/CollectorsContext";
import { isRespawnCollector } from "@/src/collectors/CollectorRouting";
import {
	FullRecovery, RespawnDecision, RespawnTerms
} from "@/src/components/RespawnTerms";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	Note, Screen
} from "@/src/design/Primitives";
import {
	ActionBanner, Card, EntryRow, ExpandableList, Gauge
} from "@/src/design/Sections";
import {
	TabBarSpaceProvider, useTabBarSpace
} from "@/src/design/TabBarSpace";
import { formatNumber } from "@/src/display/Amounts";
import { ADVENTURE_JOURNAL } from "@/src/navigation/AdventureTools";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import {
	cycleWindow, FarewellEmblem, FarewellPage, useMotionLoop
} from "@/src/design/Farewell";
import {
	HeartPulse, Sparkles
} from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { useRespawn } from "@/src/components/Utilities";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useGameDeadline } from "@/src/store/useGameDeadline";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const DEATH_MOTION = {
	driftMs: 2600,
	wispMs: 3200,
	float: -5,
	skull: 58,
	wisp: 7,
	wispRise: -28,
	wispPeak: 0.55
} as const;

/** The resurrection played between the press and the request: the skull shudders, bursts, and a heart rises in its place. */
const REVIVAL_MOTION = {
	shakeMs: 360,
	bloomMs: 900,
	skullBurst: 1.5,
	heartOvershoot: 1.25,
	ring: 96,
	ringSpread: 3.2,
	sparkRise: -70,
	sparkSize: 18,
	flashPeak: 0.45
} as const;

/** Where each wisp leaves the skull, and when in the cycle it drifts away. */
const WISPS = [
	{
		style: {
			bottom: 34, left: 38
		},
		phase: 0.05
	},
	{
		style: {
			bottom: 40, right: 36
		},
		phase: 0.36
	},
	{
		style: {
			bottom: 30, left: 62
		},
		phase: 0.67
	}
] as const;

const WISP_SPAN = 0.14;

/** Sideways drift of each spark flying out of the resurrection. */
const SPARKS = [
	-54,
	-24,
	8,
	36,
	60
] as const;

const useStyles = createStyles(colors => ({
	backdrop: {
		flex: 1, backgroundColor: colors.wash
	},
	asking: {
		gap: Theme.spacing.lg, marginTop: Theme.spacing.lg
	},

	/** In the card of the health it completes. */
	wait: {
		paddingHorizontal: Theme.spacing.md, paddingBottom: Theme.spacing.md
	},
	decision: {
		position: "absolute", left: 0, right: 0, bottom: 0, gap: Theme.spacing.md, paddingHorizontal: Theme.spacing.xl, paddingTop: Theme.spacing.md, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.wash
	},
	wisp: {
		position: "absolute", width: DEATH_MOTION.wisp, height: DEATH_MOTION.wisp, borderRadius: DEATH_MOTION.wisp / 2, backgroundColor: colors.muted
	},
	layer: {
		position: "absolute", alignItems: "center", justifyContent: "center"
	},
	ring: {
		position: "absolute", width: REVIVAL_MOTION.ring, height: REVIVAL_MOTION.ring, borderRadius: REVIVAL_MOTION.ring / 2, borderWidth: 3, borderColor: colors.green
	},
	lifeHalo: {
		position: "absolute", width: 104, height: 104, borderRadius: 52, backgroundColor: colors.greenWash
	},
	flash: {
		position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.greenWash
	}
}));

function between(value: Animated.Value, input: [number, number], output: [number, number]): Animated.AnimatedInterpolation<number> {
	return value.interpolate({
		inputRange: input, outputRange: output, extrapolate: "clamp"
	});
}

/** Green life takes over the red halo, a ring bursts outwards and sparks fly up while the heart replaces the skull. */
function RevivalBloom({ bloom }: { bloom: Animated.Value }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <>
		<Animated.View style={[styles.lifeHalo, { opacity: between(bloom, [0, 0.5], [0, 1]) }]} />
		<Animated.View style={[
			styles.ring, {

				// Nothing of the ring shows from under the skull before it bursts
				opacity: bloom.interpolate({
					inputRange: [
						0,
						0.29,
						0.3,
						1
					],
					outputRange: [
						0,
						0,
						0.9,
						0
					]
				}),
				transform: [{ scale: between(bloom, [0.3, 1], [0.5, REVIVAL_MOTION.ringSpread]) }]
			}
		]} />
		{SPARKS.map(drift => <Animated.View key={drift} style={[
			styles.layer, {
				opacity: bloom.interpolate({
					inputRange: [
						0,
						0.45,
						0.7,
						1
					],
					outputRange: [
						0,
						0,
						1,
						0
					]
				}),
				transform: [
					{ translateX: between(bloom, [0.45, 1], [0, drift]) },
					{ translateY: between(bloom, [0.45, 1], [0, REVIVAL_MOTION.sparkRise]) }
				]
			}
		]}>
			<Sparkles size={REVIVAL_MOTION.sparkSize} color={colors.gold} />
		</Animated.View>)}
		<Animated.View style={[
			styles.layer, {
				opacity: between(bloom, [0.35, 0.65], [0, 1]),
				transform: [
					{ scale: bloom.interpolate({
						inputRange: [
							0,
							0.35,
							0.75,
							1
						],
						outputRange: [
							0.3,
							0.3,
							REVIVAL_MOTION.heartOvershoot,
							1
						]
					}) }
				]
			}
		]}>
			<TwemojiIcon emoji={AppIcons.getIcon("unitValues.health")} size={DEATH_MOTION.skull} />
		</Animated.View>
	</>;
}

/** The skull hovers while faint wisps slip away from it; once the player gets up, it shudders and gives way to a heart. */
function DeathEmblem({
	shake, bloom
}: {
	shake: Animated.Value; bloom: Animated.Value;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const drift = useMotionLoop(DEATH_MOTION.driftMs, true);
	const wisps = useMotionLoop(DEATH_MOTION.wispMs, false);
	return <FarewellEmblem pulse={drift} haloColor={colors.redWash}>
		{WISPS.map(wisp => <Animated.View key={wisp.phase} style={[
			styles.wisp,
			wisp.style,
			{
				opacity: cycleWindow(wisps, {
					phase: wisp.phase, span: WISP_SPAN, rest: 0, peak: DEATH_MOTION.wispPeak
				}),
				transform: [
					{ translateY: wisps.interpolate({
						inputRange: [
							0,
							wisp.phase,
							wisp.phase + WISP_SPAN * 2,
							1
						],
						outputRange: [
							0,
							0,
							DEATH_MOTION.wispRise,
							DEATH_MOTION.wispRise
						]
					}) }
				]
			}
		]} />)}
		<RevivalBloom bloom={bloom} />
		<Animated.View style={{
			opacity: between(bloom, [0, 0.4], [1, 0]),
			transform: [
				{ translateY: drift.interpolate({
					inputRange: [0, 1], outputRange: [0, DEATH_MOTION.float]
				}) },
				{ rotate: shake.interpolate({
					inputRange: [
						0,
						0.2,
						0.4,
						0.6,
						0.8,
						1
					],
					outputRange: [
						"0deg",
						"-14deg",
						"12deg",
						"-9deg",
						"6deg",
						"0deg"
					]
				}) },
				{ scale: between(bloom, [0, 0.4], [1, REVIVAL_MOTION.skullBurst]) }
			]
		}}>
			<TwemojiIcon emoji={AppIcons.getIcon("effects.dead")} size={DEATH_MOTION.skull} />
		</Animated.View>
	</FarewellEmblem>;
}

/** Plays the resurrection before the answer is sent, and rewinds it if the character is still down afterwards. */
function useRevival(): {
	shake: Animated.Value; bloom: Animated.Value; revive: (answer: () => void) => void; rewind: () => void; reviving: boolean;
} {
	const reducedMotion = useReducedMotion();
	const [shake] = useState(() => new Animated.Value(0));
	const [bloom] = useState(() => new Animated.Value(0));
	const [reviving, setReviving] = useState(false);
	const animating = useRef(false);
	const rewind = useCallback((): void => {
		shake.setValue(0);
		bloom.setValue(0);
		setReviving(false);
	}, [shake, bloom]);
	const revive = (answer: () => void): void => {
		if (animating.current) {
			return;
		}
		setReviving(true);
		if (reducedMotion) {
			answer();
			return;
		}
		animating.current = true;
		Animated.sequence([
			Animated.timing(shake, {
				toValue: 1, duration: REVIVAL_MOTION.shakeMs, easing: Easing.linear, useNativeDriver: true
			}),
			Animated.timing(bloom, {
				toValue: 1, duration: REVIVAL_MOTION.bloomMs, easing: Easing.out(Easing.cubic), useNativeDriver: true
			})
		]).start(({ finished }) => {
			animating.current = false;
			if (finished) {
				answer();
			}
		});
	};
	return {
		shake, bloom, revive, rewind, reviving
	};
}

type RespawnRest = Extract<PlayerUtilityOutcome, { type: "respawnWait" }>;

/** The player chose to rest some more, or the terms changed under their eyes: the last word of Core on their return. */
function useRespawnRest(onRest: () => void): RespawnRest | null {
	const [rest, setRest] = useState<RespawnRest | null>(null);
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<PlayerUtilityRes>(PlayerUtilityRes.wireName, ({ outcome }) => {
		if (outcome.type !== "respawnWait") {
			return;
		}
		setRest(outcome);
		onRest();
	}), [onRest]);
	return rest;
}

/** Nothing is left to win by resting. */
function useIsRested(): boolean {
	const profile = usePlayerProfile();
	return profile.status === "ready" && profile.data.rest !== undefined && profile.data.rest.health >= profile.data.health.max;
}

/** How far the rest has gone, as the profile tells it: read before asking anything, it is what the choice is about. */
function RestProgress({ fullRecoveryAt }: { fullRecoveryAt: number | undefined }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const profile = usePlayerProfile();
	const progress = profile.status === "ready" ? profile.data : undefined;
	const rested = useIsRested();
	const recovery = fullRecoveryAt ?? progress?.rest?.fullRecoveryAt;

	// The gauge holds the health of the last profile received: it must be full when the text says so.
	useGameDeadline(GAME_ENTITIES.PROFILE, recovery ?? null);
	const wait = recovery === undefined ? null : <FullRecovery fullRecoveryAt={recovery} whole={rested} />;
	return progress?.rest
		? <Card>
			<Gauge
				label={i18n.t("app:profile.fields.health")}
				value={i18n.t("app:profile.formats.progress", {
					value: formatNumber(progress.rest.health), max: formatNumber(progress.health.max)
				})}
				ratio={progress.rest.health / progress.health.max}
				color={colors.red}
			/>
			<View style={styles.wait}>{wait}</View>
		</Card>
		: wait;
}

/** Before the terms are asked: what resting has given back, and the way to see what coming back costs. */
function AskForTerms({ rest }: { rest: RespawnRest | null }): ReactNode {
	const styles = useStyles();
	const router = useRouter();
	const {
		pending, message, respawn
	} = useRespawn();
	return <View style={styles.asking}>
		<RestProgress fullRecoveryAt={rest?.fullRecoveryAt} />
		{rest?.quoteChanged ? <Note>{i18n.t("app:death.terms.changed")}</Note> : null}
		<ActionBanner icon={HeartPulse} label={i18n.t("app:death.seeTerms")} pending={pending} onPress={respawn} />
		{message ? <Note>{message}</Note> : null}
		<ExpandableList><EntryRow
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("navigation.journal")} size={Theme.dimensions.rowEmblem} />}
			title={i18n.t("app:adventure.journal.title")}
			onPress={(): void => router.navigate(ADVENTURE_JOURNAL)}
		/></ExpandableList>
	</View>;
}

/** A dead character can only rest or get back up: the adventure gives its page to that choice, while the tabs stay in sight. */
export function DeathScreen(): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const tabBarSpace = useTabBarSpace();
	const [decisionHeight, setDecisionHeight] = useState(0);
	const {
		open, react, isAnswerPending
	} = useCollectors();
	const {
		shake, bloom, revive, rewind, reviving
	} = useRevival();
	const rest = useRespawnRest(rewind);
	const rested = useIsRested();
	const collector = open.find(isRespawnCollector);
	const quote = collector?.data.type === PLAYER_UTILITY_DATA_KINDS.RESPAWN ? collector.data.data : null;
	return <View style={styles.backdrop} testID="death-screen">
		<TabBarSpaceProvider space={quote ? Math.max(decisionHeight, tabBarSpace) : tabBarSpace}>
			<Screen>
				<FarewellPage
					emblem={<DeathEmblem shake={shake} bloom={bloom} />}
					eyebrow={i18n.t("app:death.eyebrow")}
					eyebrowColor={colors.redInk}
					title={i18n.t("app:death.title")}
					{...quote || rested ? {} : { description: i18n.t("app:death.choice") }}
				/>
				{quote ? <RespawnTerms quote={quote} /> : <AskForTerms rest={rest} />}
			</Screen>
		</TabBarSpaceProvider>
		{quote && collector
			? <View style={[styles.decision, { paddingBottom: tabBarSpace }]} onLayout={(event): void => setDecisionHeight(event.nativeEvent.layout.height)}>
				<RespawnDecision
					key={collector.id}
					collector={collector}
					onChoose={(index): void => react(collector.id, index)}
					onAccept={revive}
					submitting={reviving || isAnswerPending(collector.id)}
				/>
			</View>
			: null}
		<Animated.View pointerEvents="none" style={[
			styles.flash, { opacity: bloom.interpolate({
				inputRange: [
					0,
					0.4,
					1
				],
				outputRange: [
					0,
					REVIVAL_MOTION.flashPeak,
					0
				]
			}) }
		]} />
	</View>;
}
