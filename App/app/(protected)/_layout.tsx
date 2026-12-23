import {
	Redirect, Stack
} from "expo-router";
import React from "react";
import { AuthContext } from "@/src/authentication/AuthContext";
import {
	SafeAreaProvider, useSafeAreaInsets
} from "react-native-safe-area-context";
import {
	ActivityIndicator, StyleSheet, Text, View
} from "react-native";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { Theme } from "@/src/design/Theme";
import { Button as DesignButton } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";
import { GameQueryProvider } from "@/src/store/GameQueryProvider";
import { CollectorsProvider } from "@/src/collectors/CollectorsContext";
import { OpenCollectors } from "@/src/collectors/OpenCollectors";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { ConnectionStatus } from "@/src/components/ConnectionStatus";
import { GameAudio } from "@/src/audio/GameAudio";
import { GameServicesLifecycle } from "@/src/gameServices/GameServicesLifecycle";
import { useAppPresence } from "@/src/networking/AppPresence";

const useStyles = createStyles(colors => ({
	overlay: {
		...StyleSheet.absoluteFill,
		backgroundColor: colors.overlay,
		justifyContent: "center",
		alignItems: "center",
		zIndex: 9999
	},
	indicatorContainer: {
		backgroundColor: colors.paper,
		borderRadius: Theme.radius,
		padding: Theme.spacing.xxl,
		elevation: 4
	},
	actions: { gap: Theme.spacing.md },
	blockingText: {
		fontFamily: Theme.fonts.regular,
		color: colors.ink,
		marginBottom: Theme.spacing.md,
		textAlign: "center"
	},
	authenticatedRoot: { flex: 1 }
}));

const ALLOWED_AUTH_STATES: AuthStateEnum[] = [
	AuthStateEnum.RECONNECTING_NO_PACKET_QUEUE,
	AuthStateEnum.RECONNECTING_PACKET_QUEUE,
	AuthStateEnum.LOGGED_IN
];

function isAuthPending(state: AuthStateEnum): boolean {
	return state === AuthStateEnum.NOT_READY || state === AuthStateEnum.CONNECTING;
}

/** A protocol mismatch cannot be retried away when the app is the one behind: the notice has no button then. */
const OUTDATED_NOTICES: Partial<Record<AuthStateEnum, {
	message: string; canRetry: boolean;
}>> = {
	[AuthStateEnum.APP_OUTDATED]: {
		message: "app:boot.appOutdated", canRetry: false
	},
	[AuthStateEnum.SERVER_OUTDATED]: {
		message: "app:boot.serverOutdated", canRetry: true
	}
};

type BlockingActions = {
	onRetry: () => void; onLeave: () => void;
};

/** Rendered instead of the whole app, so it is a page of its own rather than a window over it. */
function BlockingNotice({
	message, onRetry, onLeave
}: {
	message: string; onRetry?: () => void; onLeave?: () => void;
}): React.ReactElement {
	const styles = useStyles();
	return (
		<View style={styles.overlay} pointerEvents="auto">
			<View style={styles.indicatorContainer}>
				<Text style={styles.blockingText}>{message}</Text>
				<View style={styles.actions}>
					{onRetry ? <DesignButton variant="primary" onPress={onRetry}>{i18n.t("app:common.reconnect")}</DesignButton> : null}
					{onLeave ? <DesignButton onPress={onLeave}>{i18n.t("app:common.logout")}</DesignButton> : null}
				</View>
			</View>
		</View>
	);
}

/** A session that cannot reach the game must never trap the player: leaving it is always offered. */
function renderBlockingState(authState: AuthStateEnum, {
	onRetry, onLeave
}: BlockingActions): React.ReactElement | null {
	if (authState === AuthStateEnum.CONNECTION_ERROR) {
		return <BlockingNotice message={i18n.t("app:common.connectionError")} onRetry={onRetry} onLeave={onLeave} />;
	}
	const outdated = OUTDATED_NOTICES[authState];
	if (outdated) {
		return <BlockingNotice message={i18n.t(outdated.message)} {...outdated.canRetry ? { onRetry } : {}} />;
	}

	return null;
}

function ReconnectingOverlay(): React.ReactElement {
	const styles = useStyles();
	const colors = useColors();
	return (
		<View style={styles.overlay} pointerEvents="auto">
			<View style={styles.indicatorContainer}>
				<ActivityIndicator size="large" color={colors.ink} />
				<Text style={styles.blockingText}>{i18n.t("app:common.waitingForConnection")}</Text>
			</View>
		</View>
	);
}

function AuthenticatedContent({ state }: { state: AuthStateEnum }): React.ReactElement {
	const styles = useStyles();
	const colors = useColors();
	const insets = useSafeAreaInsets();
	return (
		<View style={styles.authenticatedRoot}>
			<ConnectionStatus state={state} topInset={insets.top} />
			<View style={styles.authenticatedRoot}>
				{/* The tabs draw their own header under the status bar; every page pushed over them starts below it. */}
				<Stack screenOptions={{
					headerShown: false,
					contentStyle: {
						paddingTop: insets.top, backgroundColor: colors.wash
					}
				}}>
					<Stack.Screen name="(tabs)" options={{
						headerShown: false, contentStyle: { paddingTop: 0 }
					}} />
				</Stack>
				{state === AuthStateEnum.RECONNECTING_PACKET_QUEUE && <ReconnectingOverlay />}
				<OpenCollectors />
			</View>
		</View>
	);
}

function AuthenticatedLayout({ state }: { state: AuthStateEnum }): React.ReactElement {
	useAppPresence(state);
	return (
		<SafeAreaProvider>
			<GameQueryProvider authState={state}>
				<GameServicesLifecycle authState={state} />
				<GameAudio />
				<CollectorsProvider authState={state}>
					<AuthenticatedContent state={state} />
				</CollectorsProvider>
			</GameQueryProvider>
		</SafeAreaProvider>
	);
}

export default function RootLayout(): React.ReactElement | null {
	const authState = React.useContext(AuthContext);

	if (isAuthPending(authState.state)) {
		return null;
	}

	const blockingState = renderBlockingState(authState.state, {
		onRetry: authState.retry,
		onLeave: (): void => {
			authState.leave().catch((error: unknown) => console.warn("Could not leave the unreachable session", error));
		}
	});
	if (blockingState) {
		return blockingState;
	}

	if (!ALLOWED_AUTH_STATES.includes(authState.state)) {
		return <Redirect href="/login" />;
	}

	return <AuthenticatedLayout state={authState.state} />;
}
