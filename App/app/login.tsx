import {
	StyleSheet, View
} from "react-native";
import { Image } from "expo-image";
import React, {
	useEffect, useEffectEvent, useRef, useState
} from "react";
import crowniclesLogo from "@/assets/images/icon.png";
import { AuthContext } from "@/src/authentication/AuthContext";
import {
	IDENTITY_PROVIDERS, KeycloakAuth
} from "@/src/authentication/KeycloakAuth";
import {
	interruptedSignIn, onSignInReturned
} from "@/src/authentication/InterruptedSignIn";
import { KeycloakOAuth2Token } from "@/src/authentication/KeycloakOAuth2Token";
import {
	AUTH_FAILURES, AuthFailure, reasonOfUnknownError
} from "@/src/authentication/AuthFailure";
import { AuthToken } from "@/src/authentication/AuthToken";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { Theme } from "@/src/design/Theme";
import {
	Button, Note, Screen
} from "@/src/design/Primitives";
import {
	ActionBanner, LockHint, Refusal, Standing
} from "@/src/design/Sections";
import {
	AtSign, Check, MessageCircle, UserPlus
} from "@/src/design/FightIcons";
import { i18n } from "@/src/translations/i18n";
import { useLanguage } from "@/src/translations/LanguageChange";
import {
	accountDeletedStore, useAccountDeleted
} from "@/src/store/AccountDeletedStore";
import { AccountCollisionScreen } from "@/src/authentication/AccountCollisionScreen";
import { AppIncompatibilityFailure } from "@/src/networking/RestApi";

const styles = StyleSheet.create({
	screen: {
		flexGrow: 1,
		justifyContent: "center"
	},
	emblem: {
		width: 64,
		height: 64,
		borderRadius: 8
	},
	choices: {
		gap: Theme.spacing.md,
		marginTop: Theme.spacing.xl
	}
});

type LoginAuthState = React.ContextType<typeof AuthContext>;
type Authorize = () => Promise<KeycloakOAuth2Token>;

const LOGIN_ENTRIES = {
	WELCOME: "welcome",
	DISCORD: "discord",
	ACCOUNT: "account"
} as const;

type LoginEntry = typeof LOGIN_ENTRIES[keyof typeof LOGIN_ENTRIES];

type LoginChoicesProps = {
	entry: LoginEntry;
	connecting: boolean;
	onChoose: (entry: LoginEntry) => void;
	onAuthorize: (authorize: Authorize) => void;
};

/** Why the player is on this screen again, said on the screen itself rather than in a system alert. */
type LoginNotice = {
	title: string; detail?: string;
};

function interruptionNotice(): LoginNotice {
	return {
		title: i18n.t("app:auth.interrupted.title"), detail: i18n.t("app:auth.interrupted.detail")
	};
}

/** An expired session sends the player back here: the screen says why. */
function useExpiredSession(authState: LoginAuthState, onExpired: (notice: LoginNotice) => void): void {
	const { state } = authState;
	useEffect(() => {
		if (state !== AuthStateEnum.TOKEN_INVALID_OR_EXPIRED) {
			return;
		}
		onExpired({ title: i18n.t("app:auth.sessionExpired") });
	}, [
		state,
		onExpired
	]);
}

/** States of a login screen nobody is signing in from. */
const IDLE_STATES: ReadonlySet<AuthStateEnum> = new Set([AuthStateEnum.NO_TOKEN, AuthStateEnum.TOKEN_INVALID_OR_EXPIRED]);

/**
 * Picks up the sign-in the phone closed the app on: finished when its answer opened the app, otherwise explained. An account just
 * created exists by then, so starting the adventure again would lead nowhere.
 */
function useInterruptedSignIn({ state }: LoginAuthState, start: (authorize: Authorize) => void, onInterrupted: (notice: LoginNotice) => void): void {
	const pickUp = useEffectEvent(async (): Promise<void> => {
		const interrupted = await interruptedSignIn();
		if (!interrupted) {
			return;
		}
		const explain = (): void => onInterrupted(interruptionNotice());
		const { resume } = interrupted;
		if (!resume) {
			explain();
			return;
		}
		start(() => KeycloakAuth.exchangeCode(resume.code, resume.codeVerifier).catch((error: unknown): never => {
			console.warn("The interrupted sign-in could not be finished:", error);
			explain();

			// Already explained on the screen: nothing more to announce.
			throw new AuthFailure(AUTH_FAILURES.CANCELLED, "The interrupted sign-in could not be finished.");
		}));
	});
	useEffect(() => {
		if (!IDLE_STATES.has(state)) {
			return undefined;
		}
		const pickUpNow = (): void => {
			pickUp().catch((error: unknown) => console.error("The interrupted sign-in could not be picked up:", error));
		};
		pickUpNow();
		return onSignInReturned(pickUpNow);
	}, [state]);
}

type LoginNotices = {
	onNotice: (notice: LoginNotice | null) => void;

	/** The account may exist by now: the player is led to it, not to a new adventure. */
	onInterrupted: (notice: LoginNotice) => void;
};

async function handleLogin(authState: LoginAuthState, authorize: Authorize, {
	onNotice, onInterrupted
}: LoginNotices): Promise<void> {
	try {
		const authToken = AuthToken.fromKeycloakOAuth2Token(await authorize());
		await authState.enter(authToken);
	}
	catch (error) {
		const reason = reasonOfUnknownError(error);

		// Backing out of the browser is a decision the player already knows they made.
		if (reason === AUTH_FAILURES.CANCELLED) {
			return;
		}
		if (reason === AUTH_FAILURES.INTERRUPTED) {
			onInterrupted(interruptionNotice());
			return;
		}

		console.error("Login error:", error);
		onNotice({
			title: i18n.t("app:auth.loginFailed"),
			detail: error instanceof AppIncompatibilityFailure ? i18n.t(`app:boot.${error.status}`) : i18n.t(`app:auth.failures.${reason}`)
		});
	}
}

function LoginChoices({
	entry, connecting, onChoose, onAuthorize
}: LoginChoicesProps): React.ReactElement {
	if (entry === LOGIN_ENTRIES.WELCOME) {
		return <>
			<ActionBanner icon={UserPlus} label={i18n.t("app:auth.createAccount")} pending={connecting} onPress={(): void => onAuthorize(() => KeycloakAuth.register())} testID="login-register" />
			<Button disabled={connecting} onPress={(): void => onChoose(LOGIN_ENTRIES.ACCOUNT)}>{i18n.t("app:auth.alreadyHaveAccount")}</Button>
		</>;
	}
	if (entry === LOGIN_ENTRIES.DISCORD) {
		return <ActionBanner
			icon={MessageCircle}
			label={connecting ? i18n.t("app:auth.connecting") : i18n.t("app:auth.withDiscord")}
			pending={connecting}
			onPress={(): void => onAuthorize(() => KeycloakAuth.login(IDENTITY_PROVIDERS.DISCORD))}
			testID="login-discord"
		/>;
	}
	return <>
		<ActionBanner icon={AtSign} label={i18n.t("app:auth.withAccount")} pending={connecting} onPress={(): void => onAuthorize(() => KeycloakAuth.login())} testID="login-account" />
		<Button disabled={connecting} onPress={(): void => onChoose(LOGIN_ENTRIES.DISCORD)}>{i18n.t("app:auth.withDiscord")}</Button>
	</>;
}

/** States during which a login is already under way */
const CONNECTING_STATES: ReadonlySet<AuthStateEnum> = new Set([AuthStateEnum.CONNECTING]);

/** Runs one authorization at a time, clearing the previous notice */
function useAuthorization(authState: LoginAuthState, notices: LoginNotices): {
	connecting: boolean; start: (authorize: Authorize) => void;
} {
	const [authorizing, setAuthorizing] = useState(false);
	const authorizationPending = useRef(false);
	const connecting = authorizing || CONNECTING_STATES.has(authState.state);
	const start = (authorize: Authorize): void => {
		if (authorizationPending.current || connecting) {
			return;
		}
		authorizationPending.current = true;
		setAuthorizing(true);
		accountDeletedStore.dismiss();
		notices.onNotice(null);
		handleLogin(authState, authorize, notices).catch((error: unknown) => {
			console.error("Login error:", error);
		})
			.finally((): void => {
				authorizationPending.current = false;
				setAuthorizing(false);
			});
	};
	return {
		connecting, start
	};
}

function LoginStanding({ welcome }: { welcome: boolean }): React.ReactElement {
	return <Standing
		emblem={<Image source={crowniclesLogo} style={styles.emblem} contentFit="cover" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
		caption={i18n.t(welcome ? "app:auth.caption" : "app:auth.title")}
		title={i18n.t(welcome ? "app:auth.title" : "app:auth.loginTitle")}
		subtitle={i18n.t(welcome ? "app:auth.welcome" : "app:auth.chooseAccount")}
	/>;
}

function LoginNoticeView({ notice }: { notice: LoginNotice | null }): React.ReactElement | null {
	if (!notice) {
		return null;
	}
	return <>
		<Refusal>{notice.title}</Refusal>
		{notice.detail ? <Note>{notice.detail}</Note> : null}
	</>;
}

function LoginScreen(): React.ReactElement {
	const authState = React.useContext(AuthContext);
	const [notice, setNotice] = useState<LoginNotice | null>(null);
	const [entry, setEntry] = useState<LoginEntry>(authState.state === AuthStateEnum.TOKEN_INVALID_OR_EXPIRED ? LOGIN_ENTRIES.ACCOUNT : LOGIN_ENTRIES.WELCOME);
	const accountDeleted = useAccountDeleted();
	const collision = authState.collision;
	const explainInterruption = (interruption: LoginNotice): void => {
		setEntry(LOGIN_ENTRIES.ACCOUNT);
		setNotice(interruption);
	};
	const {
		connecting, start
	} = useAuthorization(authState, {
		onNotice: setNotice, onInterrupted: explainInterruption
	});

	useExpiredSession(authState, setNotice);
	useInterruptedSignIn(authState, start, explainInterruption);

	const chooseEntry = (chosenEntry: LoginEntry): void => {
		setEntry(chosenEntry);
		if (chosenEntry === LOGIN_ENTRIES.DISCORD) {
			start(() => KeycloakAuth.login(IDENTITY_PROVIDERS.DISCORD));
		}
	};
	const leaveCollision = (): void => {
		setEntry(LOGIN_ENTRIES.WELCOME);
		authState.leave()
			.catch((error: unknown) => console.warn("Could not leave collision", error));
	};
	const backToWelcome = (): void => {
		setNotice(null);
		setEntry(LOGIN_ENTRIES.WELCOME);
	};

	if (collision) {
		return <AccountCollisionScreen state={collision} onAuthenticated={authState.enter} onCancel={leaveCollision} />;
	}

	const welcome = entry === LOGIN_ENTRIES.WELCOME;
	return (
		<Screen contentContainerStyle={styles.screen}>
			<LoginStanding welcome={welcome} />
			<LoginNoticeView notice={notice} />
			{accountDeleted
				? <LockHint lock={{
					reason: i18n.t("app:auth.accountDeleted"), icon: Check
				}} />
				: null}
			<View style={styles.choices}>
				<LoginChoices entry={entry} connecting={connecting} onChoose={chooseEntry} onAuthorize={start} />
				{welcome ? null : <Button disabled={connecting} onPress={backToWelcome}>{i18n.t("app:common.back")}</Button>}
			</View>
		</Screen>
	);
}

/** Drawn again when the language changes, the phone's included. */
export default function Login(): React.ReactElement {
	return <LoginScreen key={useLanguage()} />;
}
