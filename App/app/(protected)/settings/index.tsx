import React, {
	ReactNode, useContext, useRef, useState
} from "react";
import {
	Linking, View
} from "react-native";
import { useRouter } from "expo-router";
import {
	nativeApplicationVersion, nativeBuildVersion
} from "expo-application";
import Constants from "expo-constants";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { VersionReq } from "ws-packets/src/fromClient/PlayerUtilityReq";
import { VersionRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { AuthContext } from "@/src/authentication/AuthContext";
import {
	EmailChange, useEmailChange
} from "@/src/authentication/EmailChange";
import {
	PasswordChange, usePasswordChange
} from "@/src/authentication/AccountAction";
import { PreferencesContext } from "@/src/preferences/PreferencesContext";
import {
	TRAVEL_ADVICE_LEVEL, travelAdvicePreference, useTravelAdvicesShown
} from "@/src/preferences/TravelAdvicePreference";
import {
	HAPTICS_MODES, HapticsMode, hapticsPreference, useHapticsMode
} from "@/src/preferences/HapticsPreference";
import {
	musicPreference, soundsPreference
} from "@/src/preferences/AudioPreference";
import { fightStoriesPreference } from "@/src/preferences/FightPreference";
import { useSwitchedOn } from "@/src/preferences/SwitchPreference";
import { ImpactFeedbackStyle } from "expo-haptics";
import { Haptics } from "@/src/design/Haptics";
import { Sounds } from "@/src/audio/Sounds";
import { GameClient } from "@/src/networking/GameClient";
import { useGameQuery } from "@/src/store/useGameQuery";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useFightSpeed } from "@/src/store/useFightSpeed";
import { usePing } from "@/src/store/usePing";
import {
	enabledCount, useNotificationPreferences
} from "@/src/store/useNotificationPreferences";
import { FIGHT_SPEEDS } from "@/src/display/FightMotion";
import { cancelReportNotification } from "@/src/notifications/ReportNotifications";
import { forgetPushDevice } from "@/src/notifications/PushRegistration";
import {
	NOTIFICATION_PERMISSIONS, useNotificationPermission
} from "@/src/notifications/NotificationPermission";
import { Page } from "@/src/design/DetailScreen";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, ChoiceRow, EntryRow, ExpandableList, QuestionSheet, Refusal, Standing, SwitchRow
} from "@/src/design/Sections";
import { SegmentedControl } from "@/src/design/SegmentedControl";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";
import { useTheme } from "@/src/design/ThemeContext";
import {
	ThemeOrigin, useThemeChange
} from "@/src/design/ThemeTransition";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	AtSign, BookOpen, CircleAlert, KeyRound, LogOut, Shield, Trash2
} from "@/src/design/FightIcons";
import { AppConstants } from "@/src/AppConstants";
import { Theme } from "@/src/design/Theme";
import { AppIcons } from "@/src/AppIcons";
import { joinLines } from "@/src/display/Paragraphs";
import { i18n } from "@/src/translations/i18n";
import {
	LANGUAGE_NAMES, languagePreference, PHONE_LANGUAGE
} from "@/src/translations/AppLanguage";
import { useDevicePreference } from "@/src/preferences/DevicePreference";
import { GameServicesSettings } from "@/src/gameServices/GameServicesSettings";
import { useLastFatalError } from "@/src/store/FatalErrorStore";
import { shareFatalError } from "@/src/components/FatalErrorScreen";
import { missionDate } from "@/src/display/Missions";

const ROW_EMBLEM_SIZE = 24;
type LegalPageUrl = typeof AppConstants.LEGAL_URLS[keyof typeof AppConstants.LEGAL_URLS];

function rowEmblem(path: string): ReactNode {
	return <TwemojiIcon emoji={AppIcons.getIcon(path)} size={ROW_EMBLEM_SIZE} />;
}

/** The installed binary is the reference; the web preview has none and falls back to the declared version. */
function appVersion(): string {
	const version = nativeApplicationVersion ?? Constants.expoConfig?.version ?? "?";
	return nativeApplicationVersion && nativeBuildVersion
		? i18n.t("app:settings.appVersionValue", {
			version, build: nativeBuildVersion
		})
		: version;
}

/** The new setting answers at once: a vibration, unless it rules one out right now. */
function chooseHapticsMode(mode: HapticsMode): void {
	hapticsPreference.set(mode);
	Haptics.impact(ImpactFeedbackStyle.Medium);
}

/** Turned on, the sounds are heard at once; turned off, the silence says it. */
function chooseSounds(on: boolean): void {
	soundsPreference.set(on);
	Sounds.play("success");
}

function AudioSettings(): ReactNode {
	return <>
		<SwitchRow
			label={i18n.t("app:settings.sounds.label")}
			caption={i18n.t("app:settings.sounds.hint")}
			value={useSwitchedOn(soundsPreference)}
			onChange={chooseSounds}
		/>
		<SwitchRow
			label={i18n.t("app:settings.music.label")}
			caption={i18n.t("app:settings.music.hint")}
			value={useSwitchedOn(musicPreference)}
			onChange={musicPreference.set}
		/>
	</>;
}

function GameSettings(): ReactNode {
	const {
		speed, setSpeed
	} = useFightSpeed();
	const travelAdvices = useTravelAdvicesShown();
	const haptics = useHapticsMode();
	return <>
		<SectionHeader first>{i18n.t("app:settings.sections.game")}</SectionHeader>
		<ExpandableList>
			<ChoiceRow label={i18n.t("app:battle.speed.label")}>
				<SegmentedControl label={i18n.t("app:battle.speed.label")} value={speed} onChange={setSpeed} options={[
					{
						value: FIGHT_SPEEDS.NORMAL, label: i18n.t("app:battle.speed.normal")
					},
					{
						value: FIGHT_SPEEDS.FAST, label: i18n.t("app:battle.speed.fast")
					}
				]} />
			</ChoiceRow>
			<SwitchRow
				label={i18n.t("app:settings.fightStories.label")}
				caption={i18n.t("app:settings.fightStories.hint")}
				value={useSwitchedOn(fightStoriesPreference)}
				onChange={fightStoriesPreference.set}
			/>
			<SwitchRow
				label={i18n.t("app:settings.travelAdvices.label")}
				caption={i18n.t("app:settings.travelAdvices.hint", { level: TRAVEL_ADVICE_LEVEL })}
				value={travelAdvices}
				onChange={travelAdvicePreference.set}
			/>
			<AudioSettings />
			<ChoiceRow label={i18n.t("app:settings.haptics.label")} caption={i18n.t("app:settings.haptics.hint")}>
				<SegmentedControl label={i18n.t("app:settings.haptics.label")} value={haptics} onChange={chooseHapticsMode} options={[
					{
						value: HAPTICS_MODES.ALWAYS, label: i18n.t("app:settings.haptics.always")
					},
					{
						value: HAPTICS_MODES.WITH_SOUND, label: i18n.t("app:settings.haptics.withSound")
					},
					{
						value: HAPTICS_MODES.NEVER, label: i18n.t("app:settings.haptics.never")
					}
				]} />
			</ChoiceRow>
		</ExpandableList>
	</>;
}

function LanguageEntry(): ReactNode {
	const router = useRouter();
	const choice = useDevicePreference(languagePreference);
	return <EntryRow
		title={i18n.t("app:settings.language.label")}
		end={choice === PHONE_LANGUAGE ? i18n.t("app:settings.language.phone") : `${AppIcons.getIcon(`languages.${choice}`)} ${LANGUAGE_NAMES[choice]}`}
		onPress={(): void => router.push("/settings/language")}
		testID="settings-language"
	/>;
}

function DisplaySettings(): ReactNode {
	const theme = useTheme();
	const changeTheme = useThemeChange();
	const touch = useRef<ThemeOrigin | null>(null);
	return <>
		<SectionHeader>{i18n.t("app:settings.sections.display")}</SectionHeader>
		<ExpandableList>
			<ChoiceRow label={i18n.t("app:settings.theme.label")}>
				<View onTouchStart={(event): void => {
					touch.current = {
						x: event.nativeEvent.pageX, y: event.nativeEvent.pageY
					};
				}}>
					<SegmentedControl label={i18n.t("app:settings.theme.label")} value={theme.preference} onChange={(preference): void => changeTheme(preference, touch.current ?? undefined)} options={[
						{
							value: THEME_PREFERENCES.SYSTEM, label: i18n.t("app:settings.theme.system")
						},
						{
							value: THEME_PREFERENCES.LIGHT, label: i18n.t("app:settings.theme.light")
						},
						{
							value: THEME_PREFERENCES.DARK, label: i18n.t("app:settings.theme.dark")
						}
					]} />
				</View>
			</ChoiceRow>
			<LanguageEntry />
		</ExpandableList>
	</>;
}

/** What the phone allows comes first: the settings chosen in the app do nothing until it does. A question never asked is no refusal. */
function notificationSummary(permission: ReturnType<typeof useNotificationPermission>["permission"], count: ReturnType<typeof enabledCount>): string | undefined {
	if (permission === NOTIFICATION_PERMISSIONS.BLOCKED) {
		return i18n.t("app:settings.notifications.summary.off");
	}
	if (permission === NOTIFICATION_PERMISSIONS.ASKABLE) {
		return i18n.t("app:settings.notifications.summary.askable");
	}
	return count ? i18n.t("app:settings.notifications.summary.count", count) : undefined;
}

function NotificationsEntry(): ReactNode {
	const router = useRouter();
	const { permission } = useNotificationPermission();
	const summary = notificationSummary(permission, enabledCount(useNotificationPreferences()));
	return <>
		<SectionHeader>{i18n.t("app:settings.sections.notifications")}</SectionHeader>
		<ExpandableList>
			<EntryRow
				emblem={rowEmblem("notifications.bell")}
				title={i18n.t("app:settings.notifications.entry")}
				{...summary ? { subtitle: summary } : {}}
				onPress={(): void => router.push("/settings/notifications")}
			/>
		</ExpandableList>
	</>;
}

async function endSession(authState: React.ContextType<typeof AuthContext>): Promise<void> {
	await cancelReportNotification();
	forgetPushDevice();
	await authState.leave();
}

type SessionExit = {
	pending: boolean;
	failed: boolean;
	leave: () => void;
};

function useSessionExit(): SessionExit {
	const authState = useContext(AuthContext);
	const leaving = useRef(false);
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);
	const leave = (): void => {
		if (leaving.current) {
			return;
		}
		leaving.current = true;
		setPending(true);
		setFailed(false);
		endSession(authState).catch((error: unknown): void => {
			console.warn("Failed to end session:", error);
			setFailed(true);
		})
			.finally((): void => {
				leaving.current = false;
				setPending(false);
			});
	};
	return {
		pending, failed, leave
	};
}

/** Leaving is confirmed in place: the session and this device's notifications go with it. */
function LogoutSheet({
	onClose, sessionExit
}: {
	onClose: () => void; sessionExit: SessionExit;
}): ReactNode {
	return <QuestionSheet
		caption={i18n.t("app:settings.sections.account")}
		title={i18n.t("app:settings.logoutConfirm.title")}
		subtitle={i18n.t("app:settings.logoutConfirm.subtitle")}
		onClose={onClose}
		testID="logout-sheet"
	>
		{sessionExit.failed ? <Refusal>{i18n.t("app:settings.changeAccountFailed")}</Refusal> : null}
		<ActionBanner icon={LogOut} label={sessionExit.pending ? i18n.t("app:settings.leavingAccount") : i18n.t("app:common.logout")} pending={sessionExit.pending} onPress={sessionExit.leave} />
	</QuestionSheet>;
}

/** What became of the last account action: shown under the list, apart from the logout sheet which tells its own failure. */
function AccountFeedback({
	emailChange, passwordChange, sessionExit, logoutOpen
}: {
	emailChange: EmailChange; passwordChange: PasswordChange; sessionExit: SessionExit; logoutOpen: boolean;
}): ReactNode {
	return <>
		{emailChange.awaitingLink ? <Note>{i18n.t("app:settings.email.awaitingLink")}</Note> : null}
		{emailChange.failed ? <Refusal>{i18n.t("app:settings.email.failed")}</Refusal> : null}
		{passwordChange.saved ? <Note>{i18n.t("app:settings.password.saved")}</Note> : null}
		{passwordChange.failed ? <Refusal>{i18n.t("app:settings.password.failed")}</Refusal> : null}
		{sessionExit.failed && !logoutOpen ? <Refusal>{i18n.t("app:settings.changeAccountFailed")}</Refusal> : null}
	</>;
}

function AccountSettings(): ReactNode {
	const router = useRouter();
	const [leaving, setLeaving] = useState(false);
	const sessionExit = useSessionExit();
	const emailChange = useEmailChange();
	const passwordChange = usePasswordChange();
	return <>
		<SectionHeader>{i18n.t("app:settings.sections.account")}</SectionHeader>
		{sessionExit.pending ? <Note>{i18n.t("app:settings.leavingAccount")}</Note> : null}
		<ExpandableList>
			<EntryRow
				emblem={<AtSign size={ROW_EMBLEM_SIZE} />}
				title={i18n.t("app:settings.email.entry")}
				subtitle={joinLines([emailChange.email, i18n.t("app:settings.email.hint")])}
				disabled={emailChange.changing || sessionExit.pending}
				onPress={emailChange.change}
			/>
			<EntryRow
				emblem={<KeyRound size={ROW_EMBLEM_SIZE} />}
				title={i18n.t("app:settings.password.entry")}
				subtitle={i18n.t("app:settings.password.hint")}
				disabled={passwordChange.running || sessionExit.pending}
				onPress={passwordChange.start}
			/>
			<EntryRow
				emblem={<LogOut size={ROW_EMBLEM_SIZE} />}
				title={i18n.t("app:common.logout")}
				subtitle={i18n.t("app:settings.logoutHint")}
				disabled={sessionExit.pending}
				onPress={(): void => setLeaving(true)}
			/>
			<EntryRow emblem={<Trash2 size={ROW_EMBLEM_SIZE} />} title={i18n.t("app:settings.deleteAccount.entry")} disabled={sessionExit.pending} danger onPress={(): void => router.push("/settings/delete-account")} />
		</ExpandableList>
		<AccountFeedback emailChange={emailChange} passwordChange={passwordChange} sessionExit={sessionExit} logoutOpen={leaving} />
		{leaving
			? <LogoutSheet sessionExit={sessionExit} onClose={(): void => {
				if (!sessionExit.pending) {
					setLeaving(false);
				}
			}} />
			: null}
	</>;
}

function DeveloperTools(): ReactNode {
	const router = useRouter();
	const ping = usePing();
	const latency = ping.latency === null ? undefined : i18n.t("app:settings.pingValue", { value: ping.latency });
	return <>
		<EntryRow
			title={i18n.t("app:settings.ping")}
			{...latency ? { end: latency } : {}}
			disabled={ping.pending}
			onPress={ping.measure}
		/>
		<EntryRow title={i18n.t("app:settings.testCommands.title")} onPress={(): void => router.push("/settings/test-commands")} />
	</>;
}

/** The last error that stopped the app, handed over as text to whoever investigates it. */
function LastCrashEntry(): ReactNode {
	const record = useLastFatalError();
	return record
		? <EntryRow
			emblem={<CircleAlert size={ROW_EMBLEM_SIZE} />}
			title={i18n.t("app:settings.lastCrash.title")}
			subtitle={i18n.t("app:settings.lastCrash.subtitle", { date: missionDate(record.occurredAt) })}
			onPress={(): void => shareFatalError(record)}
		/>
		: null;
}

function AboutSettings(): ReactNode {
	const preferences = useContext(PreferencesContext);
	const [legalLinkFailed, setLegalLinkFailed] = useState(false);
	const version = useGameQuery(GAME_ENTITIES.VERSION, () => GameClient.request(makeFromClientPacket(VersionReq, {}), VersionRes));
	const openLegalPage = (url: LegalPageUrl): void => {
		setLegalLinkFailed(false);
		Linking.openURL(url).catch(() => setLegalLinkFailed(true));
	};
	return <>
		<SectionHeader>{i18n.t("app:settings.sections.about")}</SectionHeader>
		<ExpandableList>
			<EntryRow emblem={<Shield size={ROW_EMBLEM_SIZE} />} title={i18n.t("app:settings.legal.privacy")} onPress={(): void => openLegalPage(AppConstants.LEGAL_URLS.PRIVACY)} />
			<EntryRow emblem={<BookOpen size={ROW_EMBLEM_SIZE} />} title={i18n.t("app:settings.legal.terms")} onPress={(): void => openLegalPage(AppConstants.LEGAL_URLS.TERMS)} />
			<EntryRow title={i18n.t("app:settings.appVersion")} end={appVersion()} />
			<EntryRow title={i18n.t("app:settings.coreVersion")} end={version.status === "ready" ? version.data.coreVersion : i18n.t("app:common.loading")} />
			<LastCrashEntry />
			<SwitchRow label={i18n.t("app:settings.developerMode")} value={preferences.getDevMode()} onChange={preferences.setDevMode} />
			{preferences.getDevMode() ? <DeveloperTools /> : null}
		</ExpandableList>
		<Note>{i18n.t("app:settings.legal.illustrations")}</Note>
		{legalLinkFailed ? <Refusal>{i18n.t("app:settings.legal.openFailed")}</Refusal> : null}
	</>;
}

export default function Settings(): ReactNode {
	const router = useRouter();
	return <Page
		onClose={router.back}
		heading={<Standing
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("other.gear")} size={Theme.dimensions.headerIcon} />}
			caption={i18n.t("app:settings.eyebrow")}
			title={i18n.t("app:settings.title")}
		/>}
	>
		<GameSettings />
		<DisplaySettings />
		<NotificationsEntry />
		<GameServicesSettings />
		<AccountSettings />
		<AboutSettings />
	</Page>;
}
