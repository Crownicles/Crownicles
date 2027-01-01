import {
	ReactNode, useEffect, useRef, useState
} from "react";
import {
	useLocalSearchParams, useNavigation, useRouter
} from "expo-router";
import {
	ActivityIndicator, Animated, Easing, Text, View
} from "react-native";
import { soundOfDash } from "@/src/audio/RoadSounds";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import { useQueryClient } from "@tanstack/react-query";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { ReportUseTokensReq } from "ws-packets/src/fromClient/ReportUseTokensReq";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import { ReportViewRes } from "ws-packets/src/fromServer/report/ReportViewRes";
import {
	ReportBigEventFightResultRes, ReportBigEventResultRes
} from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import {
	ReportTokenMerchantBoughtRes,
	ReportTokenMerchantCannotAffordRes,
	ReportTokenMerchantCharityAlreadyUsedRes,
	ReportTokenMerchantCharityRes,
	ReportTokenMerchantFullRes,
	ReportTokenMerchantRefusedRes,
	ReportTokenMerchantTooMuchRes,
	ReportUseTokensAcceptedRes,
	ReportUseTokensRefusedRes
} from "ws-packets/src/fromServer/report/ReportTokenRes";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { REPORT_COLLECTOR_DATA_KINDS } from "ws-packets/src/fromServer/collectors";
import { Blocked } from "ws-packets/src/fromServer/common/Blocked";
import { AppIcons } from "@/src/AppIcons";
import {
	GameAnswer, GameClient
} from "@/src/networking/GameClient";
import { RequestState } from "@/src/store/useGameQuery";
import {
	gameKey, GAME_ENTITIES
} from "@/src/store/GameEntities";
import { useCollectors } from "@/src/collectors/CollectorsContext";
import {
	AdventureCollector,
	LotteryOutcome as LotteryOutcomeScreen,
	TokenOutcome as TokenOutcomeScreen,
	WitchOutcome as WitchOutcomeScreen
} from "@/src/collectors/AdventureCollector";
import {
	BigEventFightOutcome, BigEventOutcome as BigEventOutcomeScreen
} from "@/src/collectors/BigEventOutcome";
import {
	isAdventureScreenCollector, isBigEventCollector, isReportConfirmationCollector
} from "@/src/collectors/CollectorRouting";
import {
	type LotteryOutcome as LotteryOutcomeData,
	type TokenOutcome as TokenOutcomeData,
	reportEventStore, TokenOutcomeRequiringAcknowledgement, useActivityExitOutcome, useBigEventFightOutcome, useBigEventOutcome, useShopResult,
	useAutomaticSmallEventOutcome, useLotteryOutcome, usePveFightOutcome, useSailOutcome, useSmallEventChoiceOutcome, useTokenOutcome, useWitchOutcome
} from "@/src/collectors/ReportEventStore";
import { PveFightOutcomeScreen } from "@/src/collectors/PveFightCollector";
import { SmallEventChoiceOutcome as SmallEventChoiceOutcomeScreen } from "@/src/collectors/SmallEventChoiceOutcome";
import {
	SailBanner, SailOutcomeScreen
} from "@/src/components/SailReinforcement";
import { ShopResultScreen } from "@/src/collectors/ShopResultScreen";
import { AutomaticSmallEventOutcome as AutomaticSmallEventOutcomeScreen } from "@/src/collectors/AutomaticSmallEventOutcome";
import {
	EmptyState, Note, QuickAction, QuickActions, Screen, StoryNote
} from "@/src/design/Primitives";
import {
	ActionBanner, Figure, Figures, Standing
} from "@/src/design/Sections";
import { BottomSheet } from "@/src/design/BottomSheet";
import { Entrance } from "@/src/design/Entrance";
import { HappyEmblem } from "@/src/components/CureEmblem";
import {
	acceptAnswer, celebrate, PendingAction
} from "@/src/components/PendingAction";
import {
	AffectionCard, AffectionEmblem
} from "@/src/components/Affection";
import {
	ActivityExitOutcomeScreen, ActivityExits
} from "@/src/components/ActivityExits";
import {
	DeathThreat, DebtNotice
} from "@/src/components/DeathThreats";
import {
	isAlterationReport, reportReadyAt
} from "@/src/display/ReportTiming";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";
import { useScreenFocused } from "@/src/store/useScreenFocused";
import {
	TRAVEL_DASH_MS, travelDashStore
} from "@/src/store/TravelDashStore";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	SilentAnswer, useReportShortcut
} from "@/src/store/useReportShortcut";
import {
	BookOpen, Clock3
} from "@/src/design/FightIcons";
import { PlayerVitals } from "@/src/components/PlayerVitals";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { i18n } from "@/src/translations/i18n";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import {
	useMissionsToClaim, useOwnInventory
} from "@/src/store/useClaimables";
import { SkyObservationSheet } from "@/src/components/SkyObservation";
import {
	ownsTelescope, useSkyObservation
} from "@/src/store/useSkyObservation";
import {
	TRAVEL_ADVICE_LEVEL, useTravelAdvicesShown
} from "@/src/preferences/TravelAdvicePreference";
import {
	KingdomMapPage, WorldMap
} from "@/src/components/WorldMap";
import { useLayout } from "@/src/design/Layout";
import { SplitView } from "@/src/design/SplitView";
import { CoveredPage } from "@/src/design/CoveredPage";
import { DetailScreen } from "@/src/design/DetailScreen";
import { useLeavePage } from "@/src/design/PageSlide";
import { Missions } from "@/src/components/Missions";
import { AdventureJournal } from "@/src/components/AdventureJournal";
import { DeathScreen } from "@/src/components/DeathScreen";
import { useDeathShown } from "@/src/components/useDeathShown";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { AdventureWelcome } from "@/src/components/AdventureWelcome";
import { MissionRewardsBanner } from "@/src/components/MissionRewards";
import { useContest } from "@/src/onboarding/Contest";
import {
	ADVENTURE_MISSIONS, ADVENTURE_TOOL_NAMES, ADVENTURE_TOOL_PARAM, AdventureToolName, NO_ADVENTURE_TOOL
} from "@/src/navigation/AdventureTools";
import {
	HOME_SERVICES, homeServiceHref
} from "@/src/navigation/HomeServices";
import { ONBOARDING_MISSION_IDS } from "ws-packets/src/objects/Onboarding";
import { GuideTip } from "@/src/onboarding/GuideTip";
import {
	OnboardingMoment, OnboardingMoments, ONBOARDING_MOMENTS, useOnboardingMoments
} from "@/src/onboarding/OnboardingStore";
import { PLAYER_EFFECTS } from "ws-packets/src/objects/PlayerUtility";
import { COMMAND_REJECTIONS } from "ws-packets/src/objects/CommandRejection";
import {
	useReportView, useReportAdvance
} from "@/src/store/useReportActions";
import { GameMutation } from "@/src/store/useGameMutation";
import { ReportCity } from "@/src/components/ReportCity";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { RoadTrack } from "@/src/components/RoadTrack";

const MILLISECONDS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;
const MILLISECONDS_PER_MINUTE = MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE;
const FULL_PROGRESS = 1;
const NO_PROGRESS = 0;
const PERCENTAGE_SCALE = 100;
const REPORT_READY_PULSE = {
	fromScale: 0.96, damping: 18, stiffness: 220, mass: 0.8
} as const;

/** The run to the next stop once tokens are spent. */
const TRAVEL_DASH = {
	durationMs: TRAVEL_DASH_MS, strideMs: 110
} as const;

/** Where the runner dashes to, and what happens once it is there. */
type TravelDash = {
	to: number; onDone: () => void;
};

type MapPoint = ReportTravelSummaryRes["startMap"];
type TravelMetrics = {
	progress: number;
	remainingMilliseconds: number;
};

const useStyles = createStyles(colors => ({
	centered: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		padding: Theme.spacing.xxl,
		backgroundColor: colors.wash
	},
	adventureRoot: { flex: 1 },
	message: {
		color: colors.muted,
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.body,
		lineHeight: Theme.lineHeight.body,
		textAlign: "center"
	},
	travelPath: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.md,
		paddingTop: Theme.spacing.xl + Theme.spacing.sm,
		paddingBottom: Theme.spacing.lg,
		paddingHorizontal: Theme.spacing.lg
	},
	mapNode: {
		width: Theme.dimensions.headerIcon,
		height: Theme.dimensions.headerIcon,
		alignItems: "center",
		justifyContent: "center"
	},
	actions: {
		gap: Theme.spacing.md,
		marginBottom: Theme.spacing.md
	}
}));

function Centered({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.centered}>{children}</View>;
}

function requestTokenAdvance(): Promise<GameAnswer<ReactionCollectorCreation>> {
	return GameClient.request(makeFromClientPacket(ReportUseTokensReq, {}), ReactionCollectorCreation, [
		ReportUseTokensAcceptedRes,
		ReportUseTokensRefusedRes,
		ReportTokenMerchantBoughtRes,
		ReportTokenMerchantTooMuchRes,
		ReportTokenMerchantFullRes,
		ReportTokenMerchantRefusedRes,
		ReportTokenMerchantCannotAffordRes,
		ReportTokenMerchantCharityRes,
		ReportTokenMerchantCharityAlreadyUsedRes
	]);
}

/** The button already names the token cost, so pressing it answers Core's confirmation, if it can be answered. */
function tokenAdvanceConfirmation(answer: GameAnswer<ReactionCollectorCreation>): SilentAnswer | null {
	if (answer.kind !== "answer") {
		return null;
	}
	const { data } = answer.packet;
	if (data.type !== REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS || data.data.playerTokens < data.data.cost) {
		return null;
	}
	return acceptAnswer(answer.packet);
}

function getEffectStartTime(packet: ReportTravelSummaryRes): number | null {
	if (packet.effectEndTime === undefined || packet.effectDuration === undefined) {
		return null;
	}
	return packet.effectEndTime - packet.effectDuration;
}

function isEffectActive(packet: ReportTravelSummaryRes, currentTime: number): boolean {
	const effectStartTime = getEffectStartTime(packet);
	return packet.effect !== undefined
    && effectStartTime !== null
    && packet.effectEndTime !== undefined
    && currentTime >= effectStartTime
    && currentTime <= packet.effectEndTime;
}

export function getTravelMetrics(packet: ReportTravelSummaryRes, currentTime: number): TravelMetrics {
	const effectDuration = packet.effectDuration ?? NO_PROGRESS;
	const tripDuration = Math.max(packet.arriveTime - packet.startTime - effectDuration, NO_PROGRESS);
	const effectStartTime = getEffectStartTime(packet);
	const effectIsActive = isEffectActive(packet, currentTime);
	let travelledTime = currentTime - packet.startTime;

	// Core drops the end of an alteration once it is over, but its duration still delays the arrival.
	if (packet.effectEndTime === undefined || currentTime > packet.effectEndTime) {
		travelledTime -= effectDuration;
	}
	else if (effectIsActive && effectStartTime !== null) {
		travelledTime -= currentTime - effectStartTime;
	}

	const boundedTravelledTime = Math.max(NO_PROGRESS, Math.min(travelledTime, tripDuration));
	return {
		progress: tripDuration === NO_PROGRESS ? FULL_PROGRESS : boundedTravelledTime / tripDuration,

		// The arrival already counts what an alteration still holds the traveller back for.
		remainingMilliseconds: Math.max(NO_PROGRESS, packet.arriveTime - currentTime)
	};
}

function formatDuration(milliseconds: number): string {
	return formatDurationMinutes(milliseconds / MILLISECONDS_PER_MINUTE);
}

function mapName(map: MapPoint): string {
	return map.id > NO_PROGRESS
		? i18n.t(`models:map_locations.${map.id}.name`)
		: i18n.t("app:adventure.unknownLocation");
}

function mapIcon(map: MapPoint): ReactNode {
	const icon = AppIcons.getIconOrNull(`mapTypes.${map.type}`);
	return icon ? <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> : null;
}

function runnerIcon(packet: ReportTravelSummaryRes): string {
	return packet.isOnBoat
		? AppIcons.getIcon("guild.isOnBoat")
		: AppIcons.getIcon("other.walking");
}

/** The road between the two maps; after a token spend, the runner dashes to the stop before it opens. */
function TravelPath({
	packet, progress, dash
}: {
	packet: ReportTravelSummaryRes; progress: number; dash: TravelDash | null;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const progressLabel = i18n.t("app:adventure.onTheRoad");
	const reducedMotion = useReducedMotion();
	const [shown] = useState(() => new Animated.Value(progress));
	const [stride] = useState(() => new Animated.Value(0));
	const reached = useRef<number | null>(null);

	useEffect(() => {
		if (dash) {
			return;
		}

		// The refreshed report may still place the runner before the stop it just dashed to.
		if (reached.current !== null && progress < reached.current) {
			return;
		}
		reached.current = null;
		shown.setValue(progress);
	}, [
		dash,
		progress,
		shown
	]);

	useEffect(() => {
		if (!dash) {
			return undefined;
		}
		if (reducedMotion) {
			reached.current = dash.to;
			shown.setValue(dash.to);
			dash.onDone();
			return undefined;
		}
		const strides = Animated.loop(Animated.sequence([
			Animated.timing(stride, {
				toValue: 1, duration: TRAVEL_DASH.strideMs, easing: Easing.out(Easing.quad), useNativeDriver: true
			}),
			Animated.timing(stride, {
				toValue: 0, duration: TRAVEL_DASH.strideMs, easing: Easing.in(Easing.quad), useNativeDriver: true
			})
		]));
		strides.start();
		Animated.timing(shown, {
			toValue: dash.to, duration: TRAVEL_DASH.durationMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: true
		}).start(() => {
			reached.current = dash.to;
			strides.stop();
			stride.setValue(0);
			dash.onDone();
		});
		return (): void => strides.stop();
	}, [
		dash,
		reducedMotion,
		shown,
		stride
	]);

	return (
		<View
			accessible
			accessibilityLabel={`${progressLabel}: ${Math.round(progress * PERCENTAGE_SCALE)}%`}
			style={styles.travelPath}
		>
			<View style={styles.mapNode}>{mapIcon(packet.startMap)}</View>
			<RoadTrack progress={shown} stride={stride} runner={runnerIcon(packet)} fillColor={colors.ink} />
			<View style={styles.mapNode}>{mapIcon(packet.endMap)}</View>
		</View>
	);
}


/** The last minute before a stop is counted in seconds, so the wait visibly runs down. */
function formatCountdown(milliseconds: number): string {
	return milliseconds < MILLISECONDS_PER_MINUTE
		? i18n.t("app:adventure.duration.seconds", { count: Math.ceil(milliseconds / MILLISECONDS_PER_SECOND) })
		: formatDuration(milliseconds);
}

function nextStopDuration(packet: ReportTravelSummaryRes, currentTime: number): string {
	if (packet.nextStopTime <= currentTime) {
		return i18n.t("app:adventure.now");
	}
	return formatCountdown(packet.nextStopTime - currentTime);
}

function hasNextStop(packet: ReportTravelSummaryRes): boolean {
	return packet.nextStopTime <= packet.arriveTime;
}

/**
 * Tied to the next stop rather than drawn at random: the screen is drawn again whenever the report
 * changes, and an advice changing under the player's eyes reads as a glitch. Reaching a stop brings a new one.
 */
function travelAdvice(stopTime: number): string {
	const advices = i18n.tArrayWithoutCommands("advices:advices");
	return advices.length === 0 ? "" : advices[Math.abs(stopTime) % advices.length];
}

function useTravelAdvice(stopTime: number): string {
	const shown = useTravelAdvicesShown();
	const profile = usePlayerProfile();
	const experienced = profile.status === "ready" && profile.data.level >= TRAVEL_ADVICE_LEVEL;
	return shown && experienced ? travelAdvice(stopTime) : "";
}

export function reportRefreshDelay(packet: ReportTravelSummaryRes, now = Date.now()): number | null {
	const nextRefresh = reportReadyAt(packet);
	return nextRefresh !== undefined && nextRefresh > now ? nextRefresh - now : null;
}

function useReportRefreshAtNextStop(packet: ReportTravelSummaryRes | null): void {
	const queryClient = useQueryClient();
	const nextStopTime = packet?.nextStopTime;
	const arriveTime = packet?.arriveTime;

	useEffect(() => {
		if (!packet) {
			return undefined;
		}
		const delay = reportRefreshDelay(packet);
		if (delay === null) {
			return undefined;
		}
		const timeoutId = setTimeout(() => {
			queryClient.invalidateQueries({
				queryKey: gameKey(GAME_ENTITIES.REPORT), refetchType: "active"
			})
				.catch(error => console.error("Failed to refresh report at next stop:", error));
		}, delay);
		return (): void => {
			clearTimeout(timeoutId);
		};
	}, [
		arriveTime,
		nextStopTime,
		packet,
		queryClient
	]);
}

type CollectorOutcomeViewProps = {
	bigEventCollector: ReactionCollectorCreation | undefined;
	adventureCollector: ReactionCollectorCreation | undefined;
	bigEventOutcome: ReportBigEventResultRes | null;
	bigEventFight: ReportBigEventFightResultRes | null;
	lotteryOutcome: LotteryOutcomeData | null;
	witchOutcome: ReturnType<typeof useWitchOutcome>;
	choiceOutcome: ReturnType<typeof useSmallEventChoiceOutcome>;
	automaticOutcome: ReturnType<typeof useAutomaticSmallEventOutcome>;
	pveFightOutcome: ReturnType<typeof usePveFightOutcome>;
	tokenOutcome: TokenOutcomeData | null;
	activityExit: ReturnType<typeof useActivityExitOutcome>;
	sailOutcome: ReturnType<typeof useSailOutcome>;
	shopResult: ReturnType<typeof useShopResult>;
	reactToCollector: (collectorId: string, reactionIndex: number) => void;
	isAnswerPending: (collectorId: string) => boolean;
	continueAfterBigEvent: () => void;
	continueAfterBigEventFight: () => void;
	continueAfterTokenOutcome: () => void;
	continueAfterActivityExit: () => void;
	continueAfterSail: () => void;
};

export function tokenOutcomeNeedsAcknowledgement(outcome: TokenOutcomeData): outcome is TokenOutcomeRequiringAcknowledgement {
	return outcome.kind !== "used"
		&& outcome.kind !== "useRefused"
		&& outcome.kind !== "merchantRefused";
}

function collectorScreen(
	collector: ReactionCollectorCreation,
	reactToCollector: CollectorOutcomeViewProps["reactToCollector"],
	isAnswerPending: CollectorOutcomeViewProps["isAnswerPending"]
): ReactNode {
	return <AdventureCollector
		collector={collector}
		onChoose={(reactionIndex): void => reactToCollector(collector.id, reactionIndex)}
		submitting={isAnswerPending(collector.id)}
	/>;
}

function storedEventOutcome({
	bigEventOutcome, bigEventFight, lotteryOutcome, witchOutcome, choiceOutcome, automaticOutcome, pveFightOutcome, continueAfterBigEvent, continueAfterBigEventFight
}: Pick<
	CollectorOutcomeViewProps,
	"bigEventOutcome" | "bigEventFight" | "lotteryOutcome" | "witchOutcome" | "choiceOutcome" | "automaticOutcome" | "pveFightOutcome"
	| "continueAfterBigEvent" | "continueAfterBigEventFight"
>): ReactNode {
	if (bigEventOutcome) {
		return <BigEventOutcomeScreen outcome={bigEventOutcome} onContinue={continueAfterBigEvent} />;
	}
	if (bigEventFight) {
		return <BigEventFightOutcome outcome={bigEventFight} onContinue={continueAfterBigEventFight} />;
	}
	if (lotteryOutcome) {
		return <LotteryOutcomeScreen outcome={lotteryOutcome} onContinue={reportEventStore.clearLottery} />;
	}
	if (witchOutcome) {
		return <WitchOutcomeScreen outcome={witchOutcome} onContinue={reportEventStore.clearWitch} />;
	}
	if (choiceOutcome) {
		return <SmallEventChoiceOutcomeScreen outcome={choiceOutcome} onContinue={reportEventStore.clearChoice} />;
	}
	if (automaticOutcome) {
		return <AutomaticSmallEventOutcomeScreen outcome={automaticOutcome} onContinue={reportEventStore.clearAutomatic} />;
	}
	if (pveFightOutcome) {
		return <PveFightOutcomeScreen outcome={pveFightOutcome} onContinue={reportEventStore.clearPveFight} />;
	}
	return null;
}

function storedRecoveryOutcome({
	tokenOutcome, activityExit, sailOutcome, shopResult, continueAfterTokenOutcome, continueAfterActivityExit, continueAfterSail
}: Pick<
	CollectorOutcomeViewProps,
	"tokenOutcome" | "activityExit" | "sailOutcome" | "shopResult" | "continueAfterTokenOutcome" | "continueAfterActivityExit" | "continueAfterSail"
>): ReactNode {
	if (tokenOutcome && tokenOutcomeNeedsAcknowledgement(tokenOutcome)) {
		return <TokenOutcomeScreen outcome={tokenOutcome} onContinue={continueAfterTokenOutcome} />;
	}
	if (activityExit) {
		return <ActivityExitOutcomeScreen outcome={activityExit} onContinue={continueAfterActivityExit} />;
	}
	if (sailOutcome) {
		return <SailOutcomeScreen outcome={sailOutcome} onContinue={continueAfterSail} />;
	}
	if (shopResult) {
		return <ShopResultScreen result={shopResult} onContinue={reportEventStore.clearShopResult} />;
	}
	return null;
}

function collectorOutcomeView({
	bigEventCollector,
	adventureCollector,
	bigEventOutcome,
	bigEventFight,
	lotteryOutcome,
	witchOutcome,
	choiceOutcome,
	automaticOutcome,
	tokenOutcome,
	activityExit,
	sailOutcome,
	shopResult,
	pveFightOutcome,
	reactToCollector,
	isAnswerPending,
	continueAfterBigEvent,
	continueAfterBigEventFight,
	continueAfterTokenOutcome,
	continueAfterActivityExit,
	continueAfterSail
}: CollectorOutcomeViewProps): ReactNode {
	if (bigEventCollector) {
		return collectorScreen(bigEventCollector, reactToCollector, isAnswerPending);
	}
	const eventOutcome = storedEventOutcome({
		bigEventOutcome, bigEventFight, lotteryOutcome, witchOutcome, choiceOutcome, automaticOutcome, pveFightOutcome, continueAfterBigEvent, continueAfterBigEventFight
	});
	if (eventOutcome) {
		return eventOutcome;
	}
	const recoveryOutcome = storedRecoveryOutcome({
		tokenOutcome, activityExit, sailOutcome, shopResult, continueAfterTokenOutcome, continueAfterActivityExit, continueAfterSail
	});
	if (recoveryOutcome) {
		return recoveryOutcome;
	}
	if (adventureCollector) {
		return collectorScreen(adventureCollector, reactToCollector, isAnswerPending);
	}
	return null;
}

function ReportFailure({ state }: { state: Extract<RequestState<ReportViewRes>, { status: "failed" }> }): ReactNode {
	const rejection = state.rejection;
	if (rejection?.type === COMMAND_REJECTIONS.EFFECT && rejection.currentEffectId === PLAYER_EFFECTS.DEAD) {
		return <DeathScreen />;
	}
	return <Screen><GameQueryContent state={state} entity={GAME_ENTITIES.REPORT}>{() => null}</GameQueryContent></Screen>;
}

function ReportStatusView({
	reportState,
	waitingForCollector
}: {
	reportState: RequestState<ReportViewRes>;
	waitingForCollector: boolean;
}): ReactNode {
	const styles = useStyles();
	if (waitingForCollector) {
		return <Centered><EmptyState>{i18n.t("app:collector.pending")}</EmptyState></Centered>;
	}
	switch (reportState.status) {
		case "loading":
			return (
				<Centered>
					<ActivityIndicator />
					<Text style={styles.message}>{i18n.t("app:common.loading")}</Text>
				</Centered>
			);
		case "empty":
			return <Centered><EmptyState>{i18n.t("app:adventure.empty")}</EmptyState></Centered>;
		case "failed":
			return <ReportFailure state={reportState} />;
		case "ready":
			return null;
		default:
			return null;
	}
}

function RoutePanel({
	packet, metrics, dash
}: {
	packet: ReportTravelSummaryRes;
	metrics: TravelMetrics;
	dash: TravelDash | null;
}): ReactNode {
	return <TravelPath packet={packet} progress={metrics.progress} dash={dash} />;
}

function offersTokens(packet: ReportTravelSummaryRes): boolean {
	return packet.tokens !== undefined && (!packet.isInCity || isAlterationReport(packet));
}


function alterationTitle(packet: ReportTravelSummaryRes): string {
	return packet.effect ? i18n.t(`error:effects.${packet.effect}.self`) : i18n.t("app:adventure.alteration.title");
}

function alterationRemainingMilliseconds(packet: ReportTravelSummaryRes, metrics: TravelMetrics, currentTime: number): number {
	if (packet.effectEndTime === undefined) {
		return metrics.remainingMilliseconds;
	}
	return Math.max(0, packet.effectEndTime - currentTime);
}

function AlterationPanel({
	packet, metrics, currentTime
}: {
	packet: ReportTravelSummaryRes;
	metrics: TravelMetrics;
	currentTime: number;
}): ReactNode {
	const remainingMilliseconds = alterationRemainingMilliseconds(packet, metrics, currentTime);
	return <Figures items={[
		{
			caption: i18n.t("app:adventure.alteration.fields.timeRemaining"), value: formatDuration(remainingMilliseconds)
		}
	]} />;
}

type AdventureContext = {
	packet: ReportTravelSummaryRes;
	currentTime: number;
	metrics: TravelMetrics;
	destination: string;
};

/** Where the traveller stands: arrived, waiting at a stop the report will open, or still walking. */
const JOURNEY_STAGES = {
	ARRIVED: "arrived", STOP_DUE: "stopDue", TRAVELLING: "travelling"
} as const;
type JourneyStage = typeof JOURNEY_STAGES[keyof typeof JOURNEY_STAGES];

function journeyStage({
	packet, metrics, currentTime
}: AdventureContext): JourneyStage {
	if (metrics.remainingMilliseconds <= 0) {
		return JOURNEY_STAGES.ARRIVED;
	}
	return packet.nextStopTime <= currentTime ? JOURNEY_STAGES.STOP_DUE : JOURNEY_STAGES.TRAVELLING;
}

function travelTitle(context: AdventureContext): string {
	if (journeyStage(context) === JOURNEY_STAGES.ARRIVED) {
		return i18n.t("app:adventure.travel.arrivedTitle");
	}
	const {
		healthAlert, affectionSheet, lastSmallEventId
	} = context.packet;
	if (healthAlert) {
		return i18n.t("app:adventure.travel.titleThreatened");
	}
	if (affectionSheet) {
		return i18n.t("app:adventure.travel.titleAffected");
	}
	const lastSmallEvent = lastSmallEventId ? AppIcons.getIconOrNull(`smallEvents.${lastSmallEventId}`) : null;
	return lastSmallEvent
		? i18n.t("app:adventure.travel.titleWithLastEvent", { smallEvent: lastSmallEvent })
		: i18n.t("app:adventure.travel.title");
}

function adventureTitle(context: AdventureContext): string {
	if (isAlterationReport(context.packet)) {
		return alterationTitle(context.packet);
	}
	if (context.packet.isInCity) {
		return i18n.t("app:adventure.cityTitle");
	}
	return travelTitle(context);
}

function travelHeading({
	packet, destination
}: AdventureContext): string {
	const { id } = packet.endMap;
	return id > NO_PROGRESS
		? i18n.t("app:adventure.travel.heading", {
			destination, particle: i18n.t(`models:map_locations.${id}.particle`)
		})
		: destination;
}

function travelSubtitle(context: AdventureContext): string {
	const { destination } = context;
	if (journeyStage(context) === JOURNEY_STAGES.ARRIVED) {
		return i18n.t("app:adventure.travel.arrivedSubtitle", { destination });
	}
	return travelHeading(context);
}

function adventureSubtitle(context: AdventureContext): string {
	const {
		packet, currentTime, metrics, destination
	} = context;
	if (isAlterationReport(packet)) {
		return i18n.t("app:adventure.alteration.description", { time: formatDuration(alterationRemainingMilliseconds(packet, metrics, currentTime)) });
	}
	if (packet.isInCity) {
		return i18n.t("app:adventure.citySubtitle", { location: destination });
	}
	return travelSubtitle(context);
}

/** The emblem shows how the player is doing: the alteration holding them back, or a smile when all is well. */
function adventureEmblem(packet: ReportTravelSummaryRes): ReactNode {
	if (!isAlterationReport(packet)) {
		if (packet.affectionSheet) {
			return <AffectionEmblem affectionId={packet.affectionSheet.affectionId} />;
		}
		if (packet.healthAlert) {
			return <TwemojiIcon emoji={AppIcons.getIcon("unitValues.lostHealth")} size={Theme.dimensions.headerIcon} />;
		}
		const healthy = AppIcons.getIconOrNull("effects.none");
		return healthy ? <HappyEmblem emoji={healthy} /> : null;
	}
	const icon = packet.effect ? AppIcons.getIconOrNull(`effects.${packet.effect}`) : null;
	return icon ? <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> : null;
}

/** Only what is still ahead is counted: an arrived traveller has no time left, a waiting stop no countdown. */
function travelFigures(context: AdventureContext): Figure[] {
	const {
		packet, metrics, currentTime
	} = context;
	const stage = journeyStage(context);
	return [
		...stage === JOURNEY_STAGES.ARRIVED
			? []
			: [
				{
					caption: i18n.t("app:adventure.fields.timeRemaining"), value: formatCountdown(metrics.remainingMilliseconds)
				}
			],
		...stage === JOURNEY_STAGES.TRAVELLING && hasNextStop(packet)
			? [
				{
					caption: i18n.t("app:adventure.fields.nextStop"), value: nextStopDuration(packet, currentTime)
				}
			]
			: [],
		...packet.points.show
			? [
				{
					caption: i18n.t("app:adventure.fields.points"), value: String(packet.points.cumulated), unit: "score"
				}
			]
			: []
	];
}

/** Where nothing but time brings the next stop, tokens included. */
const WAITING_PLACES = {
	JAILED: "jailed", BOAT: "boat", ISLAND: "island"
} as const;
type WaitingPlace = typeof WAITING_PLACES[keyof typeof WAITING_PLACES];

/** The report shows the island energy for the whole exploration, boats included. */
function waitingPlace(packet: ReportTravelSummaryRes): WaitingPlace | null {
	if (packet.effect === PLAYER_EFFECTS.JAILED) {
		return WAITING_PLACES.JAILED;
	}
	if (packet.isOnBoat) {
		return WAITING_PLACES.BOAT;
	}
	return packet.energy.show ? WAITING_PLACES.ISLAND : null;
}

/** Greyed until the stop is reached: the countdown above already says when, and the place why nothing hastens it. */
function ReportAdvance({
	reportReady, reportAction, place
}: {
	reportReady: boolean; reportAction: GameMutation<void>; place: WaitingPlace | null;
}): ReactNode {
	return <>
		{reportAction.message ? <Note>{reportAction.message}</Note> : null}
		<ActionBanner
			icon={BookOpen}
			label={i18n.t("app:adventure.continueReport")}
			pending={reportAction.pending}
			disabled={!reportReady}
			{...!reportReady && place
				? { hint: {
					reason: i18n.t(`app:adventure.waiting.${place}`), icon: Clock3
				} }
				: {}}
			onPress={(): void => {
				reportAction.submit().catch(console.error);
			}}
		/>
	</>;
}

/** Tokens reach the stop now; the onboarding has already told what they are for. */
function TokenAdvance({
	tokens, reportAction, advance
}: {
	tokens: NonNullable<ReportTravelSummaryRes["tokens"]>;
	reportAction: GameMutation<void>;
	advance: PendingAction;
}): ReactNode {
	return <>
		{reportAction.message ? <Note>{reportAction.message}</Note> : null}
		<ActionBanner
			icon={BookOpen}
			emoji={AppIcons.getIcon("unitValues.token")}
			label={tokens.canAfford
				? i18n.t("app:adventure.quick.advanceWithCost", { count: tokens.cost })
				: i18n.t("app:adventure.quick.getTokens")}
			pending={advance.pending || reportAction.pending}
			onPress={advance.onPress}
		/>
	</>;
}

/** Tokens are only worth spending while the report is not ready yet. */
function tokenOffer(packet: ReportTravelSummaryRes, reportReady: boolean): NonNullable<ReportTravelSummaryRes["tokens"]> | null {
	return reportReady || !offersTokens(packet) ? null : packet.tokens ?? null;
}

/** A greyed report says nothing the figures do not: waking up or setting off, when it is offered, is the thing to do. */
function exitReplacesReport(packet: ReportTravelSummaryRes, reportReady: boolean): boolean {
	return !reportReady && Boolean(packet.wakeUp ?? packet.setOff);
}

function ReportReadyPulse({
	ready, children
}: {
	ready: boolean; children: ReactNode;
}): ReactNode {
	const reducedMotion = useReducedMotion();
	const [scale] = useState(() => new Animated.Value(1));
	const wasReady = useRef(ready);

	useEffect(() => {
		const justBecameReady = ready && !wasReady.current;
		wasReady.current = ready;
		if (!justBecameReady || reducedMotion) {
			return;
		}
		scale.setValue(REPORT_READY_PULSE.fromScale);
		Animated.spring(scale, {
			toValue: 1,
			damping: REPORT_READY_PULSE.damping,
			stiffness: REPORT_READY_PULSE.stiffness,
			mass: REPORT_READY_PULSE.mass,
			useNativeDriver: true
		}).start();
	}, [
		ready,
		reducedMotion,
		scale
	]);

	return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** A single way on: the free report once it is ready, otherwise tokens to reach the stop now. */
function JourneyAction({
	packet, reportReady, reportAction, advance
}: {
	packet: ReportTravelSummaryRes;
	reportReady: boolean;
	reportAction: GameMutation<void>;
	advance: PendingAction;
}): ReactNode {
	const tokens = tokenOffer(packet, reportReady);
	const action = tokens
		? <TokenAdvance tokens={tokens} reportAction={reportAction} advance={advance} />
		: exitReplacesReport(packet, reportReady)
			? null
			: <ReportAdvance reportReady={reportReady} reportAction={reportAction} place={waitingPlace(packet)} />;
	return action ? <ReportReadyPulse ready={reportReady}>{action}</ReportReadyPulse> : null;
}

const ADVENTURE_TOOLS: Record<AdventureToolName, {
	title: string; content: () => ReactNode;
}> = {
	[ADVENTURE_TOOL_NAMES.MAP]: {
		title: "app:map.title", content: WorldMap
	},
	[ADVENTURE_TOOL_NAMES.MISSIONS]: {
		title: "app:profile.titles.missions", content: Missions
	},
	[ADVENTURE_TOOL_NAMES.JOURNAL]: {
		title: "app:adventure.journal.title", content: AdventureJournal
	}
};
type AdventureTool = AdventureToolName;

function isAdventureTool(value: unknown): value is AdventureTool {
	return typeof value === "string" && Object.hasOwn(ADVENTURE_TOOLS, value);
}

/** The Cœur sylvestre opens the garden from the road, as /garden does on Discord: the shortcut appears once the heart is owned. */
function RemoteGardenShortcut(): ReactNode {
	const router = useRouter();
	const inventory = useOwnInventory();
	if (inventory.status !== "ready" || !inventory.data.hasRemoteHarvestTalisman) {
		return null;
	}
	return <QuickAction icon={AppIcons.getIcon("city.homeUpgrades.garden")} onPress={(): void => router.push(homeServiceHref(HOME_SERVICES.GARDEN))}>{i18n.t("app:city.titles.garden")}</QuickAction>;
}

/** The sky changes with the hours, so the telescope is at hand from the road once the astronomer gave it. */
function SkyShortcut(): ReactNode {
	const inventory = useOwnInventory();
	const observation = useSkyObservation();
	if (inventory.status !== "ready" || !ownsTelescope(inventory.data)) {
		return null;
	}
	return <>
		<QuickAction icon={AppIcons.getIcon("other.telescope")} onPress={observation.observe}>{i18n.t("app:sky.shortcut")}</QuickAction>
		<SkyObservationSheet observation={observation} />
	</>;
}

/** Side trips that belong to the journey screen itself, never on top of an open menu. */
function AdventureTools({ onOpen }: { onOpen: (tool: AdventureTool) => void }): ReactNode {
	const missionsToClaim = useMissionsToClaim();
	return <QuickActions>
		<QuickAction icon={AppIcons.getIcon("expedition.map")} onPress={(): void => onOpen(ADVENTURE_TOOL_NAMES.MAP)}>{i18n.t("app:map.title")}</QuickAction>
		<QuickAction icon={AppIcons.getIcon("missions.campaign")} badge={missionsToClaim} onPress={(): void => onOpen(ADVENTURE_TOOL_NAMES.MISSIONS)}>{i18n.t("app:profile.titles.missions")}</QuickAction>
		<QuickAction icon={AppIcons.getIcon("navigation.journal")} onPress={(): void => onOpen(ADVENTURE_TOOL_NAMES.JOURNAL)}>{i18n.t("app:adventure.journal.title")}</QuickAction>
		<RemoteGardenShortcut />
		<SkyShortcut />
	</QuickActions>;
}

function unseen(moments: OnboardingMoments, moment: OnboardingMoment): boolean {
	return moments.ready && !moments.seen(moment);
}

/**
 * While the contest runs, the guide leads to the first mission and says where the help is, then explains once what a token does,
 * and once why a mishap holds the traveller back.
 */
function ContestTips({
	packet, reportReady
}: {
	packet: ReportTravelSummaryRes; reportReady: boolean;
}): ReactNode {
	const router = useRouter();
	const moments = useOnboardingMoments();
	const missionId = useContest()?.missionId;
	const missionsDue = missionId === ONBOARDING_MISSION_IDS.COMMAND_MISSION;
	const tokenTip = unseen(moments, ONBOARDING_MOMENTS.TOKENS) && tokenOffer(packet, reportReady)?.canAfford === true;
	const occupiedTip = unseen(moments, ONBOARDING_MOMENTS.OCCUPIED) && packet.effect === PLAYER_EFFECTS.OCCUPIED;
	return <>
		{missionsDue
			? <GuideTip
				text={i18n.t("app:contest.tips.missions")}
				action={{
					label: i18n.t("app:contest.tips.openMissions"), onPress: (): void => router.navigate(ADVENTURE_MISSIONS)
				}}
				testID="guide-tip-missions"
			/>
			: null}
		{missionId === ONBOARDING_MISSION_IDS.COMMAND_HELP
			? <GuideTip text={i18n.t("app:contest.tips.help")} testID="guide-tip-help" />
			: null}
		{tokenTip ? <GuideTip text={i18n.t("app:contest.tips.tokens")} testID="guide-tip-tokens" /> : null}
		{occupiedTip
			? <GuideTip
				text={i18n.t("app:contest.tips.occupied")}
				action={{
					label: i18n.t("app:contest.tips.understood"), onPress: (): void => moments.mark(ONBOARDING_MOMENTS.OCCUPIED)
				}}
				testID="guide-tip-occupied"
			/>
			: null}
	</>;
}

type SheetActions = {
	advance: PendingAction;
	reportReady: boolean;
	reportAction: GameMutation<void>;
};

/** In a city with an ailment there is no road to draw: only the ailment and what curing it costs. */
function showsAilmentOnly(packet: ReportTravelSummaryRes): boolean {
	return isAlterationReport(packet) && packet.isInCity;
}

function adventureCaption(context: AdventureContext): string {
	const { packet } = context;

	// An event may have made the player leave the city as it held them back: where they are is told before the wait.
	if (isAlterationReport(packet)) {
		return packet.isInCity ? i18n.t("app:adventure.alteration.inCity", { location: context.destination }) : travelHeading(context);
	}
	if (packet.isInCity) {
		return i18n.t("app:adventure.eyebrow");
	}
	return i18n.t(journeyStage(context) === JOURNEY_STAGES.ARRIVED ? "app:adventure.travel.arrivedEyebrow" : "app:adventure.travel.eyebrow");
}

/** The only part of the journey that follows the clock, so the rest of the screen is not drawn again every second. */
function AdventureHeader({
	packet, dash
}: {
	packet: ReportTravelSummaryRes; dash: TravelDash | null;
}): ReactNode {
	const currentTime = useCurrentTime(CLOCK_INTERVALS.SECOND_MS, useScreenFocused());
	const metrics = getTravelMetrics(packet, currentTime);
	const context: AdventureContext = {
		packet, currentTime, metrics, destination: mapName(packet.endMap)
	};
	return <>
		<Standing
			emblem={adventureEmblem(packet)}
			caption={adventureCaption(context)}
			title={adventureTitle(context)}
			subtitle={adventureSubtitle(context)}
		>
			{showsAilmentOnly(packet) ? null : <RoutePanel packet={packet} metrics={metrics} dash={dash} />}
		</Standing>
		{showsAilmentOnly(packet)
			? <AlterationPanel packet={packet} metrics={metrics} currentTime={currentTime} />
			: <Figures items={travelFigures(context)} />}
	</>;
}

function AdventureActions({
	packet, actions
}: {
	packet: ReportTravelSummaryRes; actions: SheetActions;
}): ReactNode {
	const styles = useStyles();
	const tokensOffered = tokenOffer(packet, actions.reportReady) !== null;
	return <View style={styles.actions}>
		<JourneyAction
			packet={packet}
			reportReady={actions.reportReady}
			reportAction={actions.reportAction}
			advance={actions.advance}
		/>
		<ActivityExits packet={packet} quiet={!exitReplacesReport(packet, actions.reportReady) || tokensOffered} />
		{packet.sail && !actions.reportReady ? <SailBanner sail={packet.sail} /> : null}
	</View>;
}

function AdventureSheet({
	packet, actions, tools, dash
}: {
	packet: ReportTravelSummaryRes;
	actions: SheetActions;
	tools: ReactNode;
	dash: TravelDash | null;
}): ReactNode {
	const contestRunning = useContest()?.running ?? false;
	const roadAdvice = useTravelAdvice(packet.nextStopTime);

	// The advices speak of the road, of tokens above all, which are of no use there.
	const advice = waitingPlace(packet) ? "" : roadAdvice;

	return (
		<Screen>
			<AdventureHeader packet={packet} dash={dash} />
			<DeathThreat packet={packet} />
			<AdventureActions packet={packet} actions={actions} />
			{packet.affectionSheet ? <AffectionCard sheet={packet.affectionSheet} /> : null}
			<DebtNotice packet={packet} />
			{contestRunning ? <ContestTips packet={packet} reportReady={actions.reportReady} /> : null}
			{advice ? <StoryNote title={i18n.t("app:adventure.adviceIntro")}>{advice}</StoryNote> : null}
			<MissionRewardsBanner />
			{tools}
		</Screen>
	);
}

/** Where a token leads the runner, and what is heard on the way. Nobody is heard running when nobody is seen to. */
function useTokenDash(travel: ReportTravelSummaryRes | undefined): {
	nextStop: number | null; sound: Sound;
} {
	const reducedMotion = useReducedMotion();
	const nextStop = travel && !showsAilmentOnly(travel) ? getTravelMetrics(travel, travel.nextStopTime).progress : null;
	const runs = !reducedMotion && nextStop !== null;
	const sound = travel && runs ? soundOfDash(travel, nextStop) : "token";
	useEffect(() => Sounds.prepareOne(sound), [sound]);
	return {
		nextStop, sound
	};
}

function AdventureBody({
	tools, beside, onLeaveTool
}: {
	tools: ReactNode;

	/** The tool open beside the adventure, on a screen wide enough for both. */
	beside: ReactNode;
	onLeaveTool: () => void;
}): ReactNode {
	const reportState = useReportView();
	const travel = reportState.status === "ready" ? reportState.data.travel : undefined;
	const reportAction = useReportAdvance();
	useReportRefreshAtNextStop(travel ?? null);
	const queryClient = useQueryClient();
	const advance = useReportShortcut({
		request: requestTokenAdvance, confirm: tokenAdvanceConfirmation, outcome: reportEventStore.getTokenSnapshot
	});
	const [dash, setDash] = useState<TravelDash | null>(null);
	const {
		open: openCollectors, react: reactToCollector, isAnswerPending
	} = useCollectors();
	const bigEventCollector = openCollectors.find(isBigEventCollector);
	const confirmationCollector = openCollectors.find(isReportConfirmationCollector);
	const adventureCollector = openCollectors.find(isAdventureScreenCollector);
	const bigEventOutcome = useBigEventOutcome();
	const bigEventFight = useBigEventFightOutcome();
	const lotteryOutcome = useLotteryOutcome();
	const witchOutcome = useWitchOutcome();
	const choiceOutcome = useSmallEventChoiceOutcome();
	const automaticOutcome = useAutomaticSmallEventOutcome();
	const tokenOutcome = useTokenOutcome();
	const activityExit = useActivityExitOutcome();
	const sailOutcome = useSailOutcome();
	const shopResult = useShopResult();
	const pveFightOutcome = usePveFightOutcome();
	const moments = useOnboardingMoments();
	const dead = useDeathShown();

	useEffect(() => {
		travelDashStore.set(dash !== null);
		return (): void => travelDashStore.set(false);
	}, [dash]);

	useEffect(() => {
		if (!tokenOutcome || tokenOutcomeNeedsAcknowledgement(tokenOutcome)) {
			return;
		}

		// CollectorStop already invalidates profile and report for this resolved action.
		reportEventStore.clearTokens();
	}, [tokenOutcome]);

	const {
		nextStop, sound: tokenSound
	} = useTokenDash(travel);

	const advanceWithTokens = (): void => {
		moments.mark(ONBOARDING_MOMENTS.TOKENS);
		advance.run((outcome, done) => {
			if (outcome.kind !== "used") {
				done();
				return;
			}

			// Discord then asks for a report; here the runner dashes to the stop, which then opens.
			celebrate(tokenSound);
			const openStop = (): void => {
				reportAction.submit().catch(console.error)
					.finally(() => {
						setDash(null);
						done();
					});
			};
			if (nextStop === null) {
				openStop();
			}
			else {
				setDash({
					to: nextStop, onDone: openStop
				});
			}
		});
	};

	const refreshReport = (action: string): void => {
		for (const entity of [GAME_ENTITIES.PROFILE, GAME_ENTITIES.REPORT]) {
			queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(error => {
				console.error(`Failed to refresh ${entity} after ${action}:`, error);
			});
		}
	};

	// An expired event reroutes the journey after its collector stop has already refreshed the report.
	const continueAfterBigEvent = (): void => {
		reportEventStore.clear();
		refreshReport("big event");
	};

	const continueAfterTokenOutcome = (): void => {
		reportEventStore.clearTokens();
		refreshReport("token action");
	};

	const continueAfterBigEventFight = (): void => {
		reportEventStore.clearBigEventFight();
		refreshReport("big event fight");
	};

	const continueAfterActivityExit = (): void => {
		reportEventStore.clearActivityExit();
		refreshReport("activity exit");
	};

	const continueAfterSail = (): void => {
		reportEventStore.clearSail();
		refreshReport("sail reinforcement");
	};

	const collectorOutcome = collectorOutcomeView({
		bigEventCollector,
		adventureCollector,
		bigEventOutcome,
		bigEventFight,
		lotteryOutcome,
		witchOutcome,
		choiceOutcome,
		automaticOutcome,
		tokenOutcome,
		activityExit,
		sailOutcome,
		shopResult,
		pveFightOutcome,
		reactToCollector,
		isAnswerPending,
		continueAfterBigEvent,
		continueAfterBigEventFight,
		continueAfterTokenOutcome,
		continueAfterActivityExit,
		continueAfterSail
	});
	if (collectorOutcome) {
		return <SplitView main={<Entrance key={bigEventCollector?.id ?? adventureCollector?.id ?? "outcome"}>{collectorOutcome}</Entrance>} detail={beside} />;
	}
	if (dead) {
		return <SplitView main={<DeathScreen />} detail={beside} />;
	}
	const pendingReportConfirmation = confirmationCollector ? collectorScreen(confirmationCollector, reactToCollector, isAnswerPending) : null;
	if (confirmationCollector && reportState.status !== "ready") {
		return (
			<>
				<Centered><ActivityIndicator /></Centered>
				{pendingReportConfirmation}
			</>
		);
	}

	// Blocked means Core is busy with this player, not that the report is absent.
	const reportIsWaitingForCollector = reportState.status === "empty" && reportState.packetName === Blocked.wireName
		|| openCollectors.length > 0
		&& (reportState.status === "loading"
			|| reportState.status === "empty" && reportState.packetName === ReactionCollectorCreation.wireName);
	if (reportIsWaitingForCollector || reportState.status !== "ready") {
		return <ReportStatusView reportState={reportState} waitingForCollector={reportIsWaitingForCollector} />;
	}
	if (reportState.data.city) {
		return <><ReportCity city={reportState.data.city} tool={beside} onLeaveTool={onLeaveTool} />{pendingReportConfirmation}</>;
	}
	if (!travel) {
		return <>
			<AdventureWelcome />
			{pendingReportConfirmation}
		</>;
	}

	return (
		<>
			<SplitView
				main={<AdventureSheet
					packet={travel}
					actions={{
						advance: {
							pending: advance.pending, onPress: advanceWithTokens
						},
						reportReady: reportState.data.reportReady,
						reportAction
					}}
					tools={tools}
					dash={dash}
				/>}
				detail={beside}
				placeholder={<KingdomMapPage />}
			/>
			{pendingReportConfirmation}
		</>
	);
}

type TabPressNavigation = {
	addListener: (event: "tabPress", callback: () => void) => () => void; isFocused: () => boolean;
};

/** Tapping the adventure tab while a tool is open goes back to the adventure, as the other tabs pop their pages. */
function CloseOnTabPress({ close }: { close: () => void }): null {
	const navigation = useNavigation<TabPressNavigation>();
	useEffect(() => navigation.addListener("tabPress", () => {
		if (navigation.isFocused()) {
			close();
		}
	}), [navigation, close]);
	return null;
}

function LeaveOnTabPress(): ReactNode {
	return <CloseOnTabPress close={useLeavePage()} />;
}

function AdventureToolScreen({
	tool, onClose
}: {
	tool: AdventureTool; onClose: () => void;
}): ReactNode {
	const {
		title, content: Content
	} = ADVENTURE_TOOLS[tool];
	if (tool === ADVENTURE_TOOL_NAMES.MAP) {
		return <BottomSheet onClose={onClose}><CloseOnTabPress close={onClose} /><Content /></BottomSheet>;
	}
	return <DetailScreen overlay title={i18n.t(title)} eyebrow={i18n.t("app:adventure.eyebrow")} onClose={onClose}><LeaveOnTabPress /><Content /></DetailScreen>;
}

/** Another screen may ask for a tool through the route: or for the adventure without any: it is answered once, then the request is cleared. */
function useRequestedTool(open: (tool: AdventureTool | null) => void): void {
	const router = useRouter();
	const requested = useLocalSearchParams()[ADVENTURE_TOOL_PARAM];
	useEffect(() => {
		const tool = isAdventureTool(requested) ? requested : null;
		if (!tool && requested !== NO_ADVENTURE_TOOL) {
			return;
		}
		open(tool);
		router.setParams({ [ADVENTURE_TOOL_PARAM]: undefined });
	}, [
		requested,
		open,
		router
	]);
}

export default function Index(): ReactNode {
	const styles = useStyles();
	const [tool, setTool] = useState<AdventureTool | null>(null);
	useRequestedTool(setTool);
	const { panes } = useLayout();
	const dead = useDeathShown();
	const closeTool = (): void => setTool(null);
	const toolScreen = tool ? <AdventureToolScreen key={tool} tool={tool} onClose={closeTool} /> : null;
	return (
		<View style={styles.adventureRoot}>
			<CoveredPage covered={!panes && tool !== null}>
				{/* The vitals of a character who is down say zero: how far they have rested is told by their page. */}
				{dead ? null : <PlayerVitals />}
				<AdventureBody tools={<AdventureTools onOpen={setTool} />} beside={panes ? toolScreen : null} onLeaveTool={closeTool} />
			</CoveredPage>
			{panes ? null : toolScreen}
		</View>
	);
}
