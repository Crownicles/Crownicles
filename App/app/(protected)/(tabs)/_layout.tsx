import {
	ReactElement, ReactNode, useCallback, useEffect, useRef, useState
} from "react";
import {
	usePathname, useRouter
} from "expo-router";

/** Expo Router no longer accepts react-navigation directly since SDK 57, so the top tabs come from its own copy. */
import {
	type MaterialTopTabBarProps, TopTabs
} from "expo-router/js-top-tabs";
import {
	Text, TouchableOpacity, View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcons } from "@/src/AppIcons";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { i18n } from "@/src/translations/i18n";
import { useNavigationStyles } from "@/src/design/Navigation";
import {
	SwipeBackBoundary, useSwipeBackOpen
} from "@/src/design/SwipeBack";
import {
	RAIL_WIDTH, useLayout
} from "@/src/design/Layout";
import { TabBarSpaceProvider } from "@/src/design/TabBarSpace";
import { oneWordFit } from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	Castle, Compass, LucideIcon, PawPrint, Swords, UserRound
} from "@/src/design/FightIcons";
import {
	CapsuleTabBar, capsuleBarSpace, RING_TICK_MS
} from "@/src/components/CapsuleTabBar";
import { SideRail } from "@/src/components/SideRail";
import { reportWaitProgress } from "@/src/display/ReportTiming";
import { useCurrentTime } from "@/src/store/useCurrentTime";
import { useTabClaimables } from "@/src/store/useClaimables";
import { useTravelDashing } from "@/src/store/TravelDashStore";
import { useOwnPet } from "@/src/store/useKnownPet";
import { expeditionProgress } from "@/src/display/PetExpedition";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { useQueryClient } from "@tanstack/react-query";
import { KnockedOutToast } from "@/src/components/KnockedOutToast";
import {
	UnlockCelebration, useAdventureBusy, useAdventureHoldsTabs
} from "@/src/components/UnlockCelebration";
import { useDeathShown } from "@/src/components/useDeathShown";
import {
	isJourneyTab, JOURNEY_TABS, JourneyTab
} from "@/src/journey/Journey";
import {
	Journey, useJourney
} from "@/src/journey/useJourney";
import { MissionCompletedToast } from "@/src/components/MissionRewards";
import { BlessingActivatedToast } from "@/src/components/BlessingActivatedToast";
import {
	AppNotificationToast, useAppNotificationRefresh
} from "@/src/components/AppNotificationToast";
import { usePushRegistration } from "@/src/notifications/PushRegistration";
import { LevelUpToast } from "@/src/components/LevelUpToast";
import { CityStayScoreToast } from "@/src/components/CityStayScoreToast";
import { GameNoticeToast } from "@/src/components/GameNoticeToast";
import { KingChallengeToast } from "@/src/components/KingChallengeToast";
import { NewsToast } from "@/src/components/NewsToast";
import { useNewsRefresh } from "@/src/store/NewsStore";
import { MemorableMomentOverlay } from "@/src/components/MemorableMoment";
import { useNotificationNavigation } from "@/src/notifications/useNotifications";
import { allowPermissionPrompt } from "@/src/notifications/ReportNotifications";
import { useReportView } from "@/src/store/useReportActions";
import {
	ContestView, useContest
} from "@/src/onboarding/Contest";
import {
	OnboardingMoments, ONBOARDING_MOMENTS, useOnboardingMoments
} from "@/src/onboarding/OnboardingStore";
import {
	ContestSeal, DepartureFork, forkDue, sealDue, stageMoment, StopArrivedToast
} from "@/src/onboarding/OnboardingStage";
import { ADVENTURE_HOME } from "@/src/navigation/AdventureTools";
import { tabHome } from "@/src/navigation/TabPages";
import { useOutcomeShown } from "@/src/store/OutcomeShownStore";
import { RoyalLetter } from "@/src/onboarding/RoyalLetter";
import { useRoyalLetter } from "@/src/store/RoyalLetterStore";
import { ONBOARDING_MISSION_IDS } from "ws-packets/src/objects/Onboarding";
import { ReportViewRes } from "ws-packets/src/fromServer/report/ReportViewRes";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { RequestState } from "@/src/store/useGameQuery";
import { useColors } from "@/src/design/ThemeContext";
import { useReducedMotion } from "@/src/store/useReducedMotion";

/** Every tab of the app, in the order of the bar; the journey decides which of them are open. */
const TABS: readonly {
	name: JourneyTab; title: string; icon: LucideIcon;
}[] = [
	{
		name: JOURNEY_TABS.ADVENTURE, title: "app:tabs.adventure", icon: Compass
	},
	{
		name: JOURNEY_TABS.PROFILE, title: "app:tabs.profile", icon: UserRound
	},
	{
		name: JOURNEY_TABS.PET, title: "app:tabs.pet", icon: PawPrint
	},
	{
		name: JOURNEY_TABS.GUILD, title: "app:tabs.guild", icon: Castle
	},
	{
		name: JOURNEY_TABS.ARENA, title: "app:tabs.arena", icon: Swords
	}
];

/** How much of the wait for the next report has gone by; full once it can be opened, or while tokens rush there. */
function travelProgress(report: RequestState<ReportViewRes>, currentTime: number, dashing: boolean): number | undefined {
	if (report.status !== "ready") {
		return undefined;
	}
	if (!report.data.travel || currentTime === 0) {
		return undefined;
	}
	return report.data.reportReady || dashing ? 1 : reportWaitProgress(report.data.travel, currentTime);
}

function useTravelProgress(currentTime: number): number | undefined {
	const report = useReportView();
	const dashing = useTravelDashing();
	return travelProgress(report, currentTime, dashing);
}

/** How far the pet's expedition has gone; full once it is back, until its finds are claimed. */
function useExpeditionProgress(currentTime: number): number | undefined {
	const pet = useOwnPet();
	const expedition = pet.status === "ready" ? pet.data.expeditionInProgress : undefined;
	return expedition && currentTime > 0 ? expeditionProgress(expedition, currentTime) : undefined;
}

/** The server gives energy back on its own schedule: the profile is asked again meanwhile, so the ring follows. */
const ENERGY_REFRESH_MS = 60_000;

/** How full the fight energy is while it comes back; no ring once it is full. */
function useEnergyProgress(followed: boolean): number | undefined {
	const profile = usePlayerProfile();
	const queryClient = useQueryClient();
	const energy = profile.status === "ready" ? profile.data.stats?.energy : undefined;
	const regenerating = followed && energy !== undefined && energy.value < energy.max;
	useEffect(() => {
		if (!regenerating) {
			return undefined;
		}
		const refresh = setInterval(() => {
			queryClient.invalidateQueries({ queryKey: gameKey(GAME_ENTITIES.PROFILE) }).catch(console.error);
		}, ENERGY_REFRESH_MS);
		return (): void => clearInterval(refresh);
	}, [queryClient, regenerating]);
	return regenerating && energy.max > 0 ? energy.value / energy.max : undefined;
}

function ProfileIdentity({ profile }: { profile: ProfileRes | null }): ReactNode {
	const navigationStyles = useNavigationStyles();
	const classIcon = profile ? AppIcons.getIconOrNull(`classes.${profile.classId}`) : null;
	return <>
		{classIcon ? <View style={navigationStyles.profileClassIcon}><TwemojiIcon emoji={classIcon} size={Theme.fontSize.hero} /></View> : null}
		<View style={navigationStyles.profileIdentity}>
			<Text style={navigationStyles.profileName} {...oneWordFit(profile?.pseudo ?? "")}>{profile?.pseudo}</Text>
			{profile ? <Text style={navigationStyles.profileLevel}>{i18n.t("app:profile.level", { level: profile.level })}</Text> : null}
		</View>
	</>;
}

const ProfileHeader = (): ReactNode => {
	const navigationStyles = useNavigationStyles();

	/*
	 * Reads the profile from the store rather than waiting for the profile screen to fill it in:
	 * the header is shown before that screen is ever opened, and both share this single request.
	 */
	const state = usePlayerProfile();
	const router = useRouter();
	const journey = useJourney();
	const profile = state.status === "ready" ? state.data : null;

	// The pseudo leads to the player's profile, once its tab is open.
	const showProfile = journey.tabs.includes(JOURNEY_TABS.PROFILE) ? (): void => router.navigate("/profile") : undefined;
	return (
		<TouchableOpacity {...showProfile ? { accessibilityRole: "button" } : {}} disabled={!showProfile} onPress={showProfile} style={navigationStyles.profileHeader}>
			<ProfileIdentity profile={profile} />
		</TouchableOpacity>
	);
};

/** What a character who is down can still open: how they stand up again, and who they are. */
const OPEN_WHILE_DOWN: ReadonlySet<JourneyTab> = new Set([JOURNEY_TABS.ADVENTURE, JOURNEY_TABS.PROFILE]);

type KnockedOutTabs = {
	active: boolean;

	/** A dimmed tab was pressed. */
	onRefuse: () => void;
};

function NavigatorTabBar({
	state, position, emitter, journey, hidden, held, onSwitch, down
}: MaterialTopTabBarProps & {
	journey: Journey; hidden: boolean; held: boolean; onSwitch: () => void; down: KnockedOutTabs;
}): ReactNode {
	const { rail } = useLayout();
	const currentTime = useCurrentTime(RING_TICK_MS);
	const progress: Partial<Record<JourneyTab, number | undefined>> = {
		[JOURNEY_TABS.ADVENTURE]: useTravelProgress(currentTime),
		[JOURNEY_TABS.PET]: useExpeditionProgress(currentTime),
		[JOURNEY_TABS.ARENA]: useEnergyProgress(state.routes.some(route => route.name === JOURNEY_TABS.ARENA))
	};
	const claimables = useTabClaimables();
	const router = useRouter();

	// The mission that sends to the guide marks the tab holding it, as a new page would.
	const seeksGuide = useContest()?.missionId === ONBOARDING_MISSION_IDS.COMMAND_HELP;
	const tabs = state.routes.flatMap(route => {
		const tab = TABS.find(candidate => candidate.name === route.name);
		if (!tab) {
			return [];
		}

		// Down, there is nothing to follow nor to collect: the bar only leads to what is still open.
		const ring = down.active ? undefined : progress[tab.name];
		const badge = down.active ? 0 : claimables[tab.name] ?? 0;
		return [
			{
				name: tab.name,
				title: i18n.t(tab.title),
				Icon: tab.icon,
				isNew: journey.isNew(tab.name) || seeksGuide && tab.name === JOURNEY_TABS.PROFILE,
				...ring === undefined ? {} : { progress: ring },
				...badge > 0 ? { badge } : {},
				...down.active && !OPEN_WHILE_DOWN.has(tab.name) ? { dimmed: true } : {}
			}
		];
	});
	const select = (name: string): void => {
		const route = state.routes.find(candidate => candidate.name === name);
		if (!route) {
			return;
		}
		if (tabs.some(tab => tab.name === name && tab.dimmed)) {
			down.onRefuse();
			return;
		}
		const event = emitter.emit({
			type: "tabPress", target: route.key, canPreventDefault: true
		});

		// Not `navigateToTab`: it repeats the last way in, so a sub-page once opened by a shortcut would come back at every press.
		if (!event.defaultPrevented) {
			if (route.key !== state.routes[state.index].key) {
				onSwitch();
			}
			router.navigate(tabHome(name));
		}
	};
	const focused = state.routes[state.index].name;

	// The capsule stays mounted under the rail: it is what keeps the pager's position alive.
	return <>
		<CapsuleTabBar tabs={tabs} focused={focused} position={position} onSelect={select} hidden={hidden || rail} />
		{rail
			? <SideRail tabs={tabs} focused={focused} held={held} identity={<ProfileHeader />} onSelect={select} onSettings={(): void => router.push("/settings")} />
			: null}
	</>;
}

function TabsHeader(): ReactNode {
	const navigationStyles = useNavigationStyles();
	const router = useRouter();
	const insets = useSafeAreaInsets();
	return (
		<View style={[navigationStyles.header, { paddingTop: insets.top }]}>
			<View style={navigationStyles.headerSpacer} />
			<ProfileHeader />
			<TouchableOpacity accessibilityRole="button" accessibilityLabel={i18n.t("app:settings.title")} style={navigationStyles.settingsButton} onPress={(): void => router.push("/settings")}>
				<TwemojiIcon emoji={AppIcons.getIcon("other.gear")} size={Theme.dimensions.headerIcon} />
			</TouchableOpacity>
		</View>
	);
}

/** The page of a tab, beside the rail when there is one; the header is gone then, and the page starts under the clock itself. */
function TabScene({
	barSpace, children
}: {
	barSpace: number; children: ReactNode;
}): ReactNode {
	const colors = useColors();
	const insets = useSafeAreaInsets();
	const { rail } = useLayout();
	return <TabBarSpaceProvider space={rail ? 0 : barSpace}>
		<View style={[
			{ flex: 1 }, rail && {
				paddingLeft: RAIL_WIDTH, paddingTop: insets.top, backgroundColor: colors.paper
			}
		]}>{children}</View>
	</TabBarSpaceProvider>;
}

/** Longer than the pages take to slide to the tab just pressed. */
const TAB_SLIDE_MS = 600;

type TabSlide = {
	sliding: boolean;
	start: () => void;

	/** A finger drags the pages itself: nothing to protect it from. */
	drag: () => void;
	settle: () => void;

	/** Another tab was reached: unless a finger brought it, its pages are only starting to slide. */
	reach: () => void;
};

/**
 * Whether the pages are sliding to a tab the app was sent to, pressed or not. On iOS a finger laid on the pager stops the slide on the page being
 * left, while the pager believes it reached the other one: pressing the tab again then changes nothing. It takes no swipe
 * meanwhile, counted again once the tab is drawn, as a heavy one slides late.
 */
function useTabSlide(): TabSlide {
	const [slide, setSlide] = useState(0);
	const dragging = useRef(false);
	const releasedAt = useRef(0);
	const start = (): void => setSlide(current => current + 1);
	useEffect(() => {
		if (slide === 0) {
			return undefined;
		}
		const settled = setTimeout(() => setSlide(0), TAB_SLIDE_MS);
		return (): void => clearTimeout(settled);
	}, [slide]);
	return {
		sliding: slide > 0,
		start,
		drag: (): void => {
			dragging.current = true;
		},
		settle: (): void => {
			dragging.current = false;
			releasedAt.current = Date.now();
		},

		// A tab is told reached late, maybe once the next swipe began: refusing swipes then would freeze the pages halfway.
		reach: (): void => {
			if (!dragging.current && Date.now() - releasedAt.current > TAB_SLIDE_MS) {
				start();
			}
		}
	};
}

function TabPager({
	journey, down
}: {
	journey: Journey; down: KnockedOutTabs;
}): ReactNode {
	const { rail } = useLayout();
	const detailOpen = useSwipeBackOpen();
	const held = useAdventureHoldsTabs();
	const insets = useSafeAreaInsets();
	const slide = useTabSlide();
	const reducedMotion = useReducedMotion();

	// A lone tab needs no bar: the newcomer only sees the adventure until something else opens.
	const hasTabs = journey.tabs.length > 1;

	// An event holds the player on the adventure tab only: from anywhere else, the way back must stay open.
	const heldOn = (routeName: string): boolean => held && routeName === JOURNEY_TABS.ADVENTURE;
	const hidesBar = (routeName: string): boolean => !hasTabs || heldOn(routeName);
	return (
		<TopTabs
			tabBarPosition="bottom"
			tabBar={(props: MaterialTopTabBarProps) => {
				const shown = props.state.routes[props.state.index].name;
				return <NavigatorTabBar {...props} journey={journey} hidden={hidesBar(shown)} held={heldOn(shown)} onSwitch={slide.start} down={down} />;
			}}
			screenLayout={({
				route, children
			}: {
				route: { name: string }; children: ReactElement;
			}) => <TabScene barSpace={hidesBar(route.name) ? 0 : capsuleBarSpace(insets.bottom)}>{children}</TabScene>}

			// A tab is drawn once it is reached or next to the one on screen, so a swipe never lands on a blank page.
			screenOptions={({ route }: { route: { name: string } }) => ({
				swipeEnabled: !rail && !down.active && !slide.sliding && !detailOpen && hasTabs && !heldOn(route.name), animationEnabled: !reducedMotion, lazy: true, lazyPreloadDistance: 1
			})}
			screenListeners={({ route }: { route: { name: string } }) => ({
				focus: (): void => {
					slide.reach();
					if (isJourneyTab(route.name)) {
						journey.visit(route.name);
					}
				},
				swipeStart: slide.drag,
				swipeEnd: slide.settle
			})}
		>
			{TABS.map(tab => <TopTabs.Protected key={tab.name} guard={journey.tabs.includes(tab.name)}>
				<TopTabs.Screen name={tab.name} options={{ title: i18n.t(tab.title) }} />
			</TopTabs.Protected>)}
		</TopTabs>
	);
}

/** Announces what just opened; after a discovery, the next one waits for the report to move on. */
function useUnlockCelebration(journey: Journey, moment: string): ReactNode {
	const router = useRouter();
	const [heldAt, setHeldAt] = useState<string | null>(null);
	const step = journey.unannounced;
	const progress = journey.progress;
	if (!step || !progress) {
		return null;
	}
	if (heldAt === moment) {
		return null;
	}
	const hold = (): void => {
		journey.announce(step.feature);
		setHeldAt(moment);
	};
	return <UnlockCelebration
		key={step.feature}
		step={step}
		level={progress.level}
		onDiscover={(): void => {
			hold();
			journey.visit(step.tab);

			// The home of its tab goes under it: back shows what else the tab holds.
			router.navigate(step.route, { withAnchor: true });
		}}
		onLater={hold}
	/>;
}

/** The notification is asked for cold only once the app knows the player is past the contest. */
function useContestPermissionPrompt(contest: ContestView | null): void {
	const pastContest = contest !== null && !contest.running;
	useEffect(() => {
		allowPermissionPrompt(pastContest);
	}, [pastContest]);
}

function ContestOverlay({
	view, contest, moments
}: {
	view: ReportViewRes | null; contest: ContestView | null; moments: OnboardingMoments;
}): ReactNode {
	const pathname = usePathname();
	if (sealDue(contest, moments)) {
		return <ContestSeal onClose={(): void => moments.mark(ONBOARDING_MOMENTS.ROYAL_SEAL)} />;
	}
	const forkTravel = forkDue({
		view, contest, moments, pathname
	});
	return forkTravel ? <DepartureFork travel={forkTravel} onClose={(): void => moments.mark(ONBOARDING_MOMENTS.FORK)} /> : null;
}

/**
 * Stages what the contest wants the player to stop on, one thing at a time and never over a story:
 * the king's letter first, then what just opened, the royal seal, and the reminder offered on the
 * long road.
 */
function OnboardingOverlays({ journey }: { journey: Journey }): ReactNode {
	const busy = useAdventureBusy();

	// A window opened over the result of an action would leave with it, and the empty layer left behind would hold every touch.
	const outcomeShown = useOutcomeShown();
	const report = useReportView();
	const view = report.status === "ready" ? report.data : null;
	const contest = useContest();
	const moments = useOnboardingMoments();
	const letter = useRoyalLetter();
	useContestPermissionPrompt(contest);
	const unlock = useUnlockCelebration(journey, stageMoment(view));
	if (busy || outcomeShown) {
		return null;
	}
	if (letter) {
		return <RoyalLetter unread={letter} />;
	}
	return unlock ?? <ContestOverlay view={view} contest={contest} moments={moments} />;
}

function StopToast(): ReactNode {
	const busy = useAdventureBusy();
	const report = useReportView();
	const contest = useContest();
	return busy ? null : <StopArrivedToast view={report.status === "ready" ? report.data : null} contestRunning={contest?.running ?? false} />;
}

/** What comes to tell the player something: none of it matters to a character who is down. */
function LivingOverlays({ journey }: { journey: Journey }): ReactNode {
	return <>
		<OnboardingOverlays journey={journey} />
		<MissionCompletedToast />
		<BlessingActivatedToast />
		<AppNotificationToast />
		<LevelUpToast />
		<CityStayScoreToast />
		<GameNoticeToast />
		<KingChallengeToast />
		<NewsToast />
		<MemorableMomentOverlay />
		<StopToast />
	</>;
}

/** Down, the player is brought back to where they stand up again, whatever page they were on or a link leads to. */
function useKnockedOut(dead: boolean): KnockedOutTabs & { refusals: number } {
	const router = useRouter();
	const pathname = usePathname();
	const [refusals, setRefusals] = useState(0);
	const astray = dead && Object.values(JOURNEY_TABS).some(tab => !OPEN_WHILE_DOWN.has(tab) && pathname.startsWith(`/${tab}`));
	const refuse = useCallback(() => setRefusals(count => count + 1), []);
	const wasDown = useRef(false);
	useEffect(() => {
		if (dead) {
			// A link or a ranking led to a closed page: being sent back says why, as a press on its tab does. The fall itself does not.
			if (astray && wasDown.current) {
				refuse();
			}
			router.navigate(ADVENTURE_HOME);
		}
		wasDown.current = dead;
	}, [
		dead,
		astray,
		refuse,
		router
	]);
	return {
		active: dead, refusals, onRefuse: refuse
	};
}

export default function TabLayout(): ReactNode {
	const dead = useDeathShown();
	const journey = useJourney();
	const colors = useColors();
	const { rail } = useLayout();
	useNotificationNavigation(journey.progress !== null);
	usePushRegistration();
	useAppNotificationRefresh();
	useNewsRefresh();
	const down = useKnockedOut(dead);
	return (
		<View style={{
			flex: 1, backgroundColor: colors.paper
		}}>
			{rail ? null : <TabsHeader />}
			<SwipeBackBoundary><TabPager journey={journey} down={down} /></SwipeBackBoundary>
			{down.active ? <KnockedOutToast asked={down.refusals} /> : <LivingOverlays journey={journey} />}
		</View>
	);
}
