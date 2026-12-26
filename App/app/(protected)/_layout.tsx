import {
	Redirect, Stack
} from "expo-router";
import React from "react";
import { AuthContext } from "@/src/authentication/AuthContext";
import {
	SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets
} from "react-native-safe-area-context";
import {
	ActivityIndicator, StyleSheet, Text, View
} from "react-native";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { Theme } from "@/src/design/Theme";
import { i18n } from "@/src/translations/i18n";
import { GameQueryProvider } from "@/src/store/GameQueryProvider";
import { CollectorsProvider } from "@/src/collectors/CollectorsContext";
import { OpenCollectors } from "@/src/collectors/OpenCollectors";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import {
	ConnectionStatus, isConnectionLost
} from "@/src/components/ConnectionStatus";
import {
	BlockingNotice, isBlocking
} from "@/src/components/BlockingNotice";
import { GameAudio } from "@/src/audio/GameAudio";
import { GameServicesLifecycle } from "@/src/gameServices/GameServicesLifecycle";
import { useLanguage } from "@/src/translations/LanguageChange";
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
	const screenInsets = useSafeAreaInsets();

	// Under the banner, the pages no longer touch the status bar: keeping its height would leave a gap.
	const insets = isConnectionLost(state)
		? {
			...screenInsets, top: 0
		}
		: screenInsets;
	return (
		<View style={styles.authenticatedRoot}>
			<ConnectionStatus state={state} topInset={screenInsets.top} />
			<SafeAreaInsetsContext.Provider value={insets}><View style={styles.authenticatedRoot}>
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
			</View></SafeAreaInsetsContext.Provider>
		</View>
	);
}

function AuthenticatedLayout({
	state, language
}: {
	state: AuthStateEnum; language: string;
}): React.ReactElement {
	useAppPresence(state, language);
	return (
		<SafeAreaProvider>
			<GameQueryProvider authState={state}>
				<GameServicesLifecycle authState={state} />
				<GameAudio />
				<CollectorsProvider authState={state}>
					<AuthenticatedContent key={language} state={state} />
				</CollectorsProvider>
			</GameQueryProvider>
		</SafeAreaProvider>
	);
}

export default function RootLayout(): React.ReactElement | null {
	const authState = React.useContext(AuthContext);
	const language = useLanguage();

	if (isAuthPending(authState.state)) {
		return null;
	}

	if (isBlocking(authState.state)) {
		return <BlockingNotice
			key={language}
			state={authState.state}
			onRetry={authState.retry}
			onLeave={(): void => {
				authState.leave().catch((error: unknown) => console.warn("Could not leave the unreachable session", error));
			}}
		/>;
	}

	if (!ALLOWED_AUTH_STATES.includes(authState.state)) {
		return <Redirect href="/login" />;
	}

	return <AuthenticatedLayout state={authState.state} language={language} />;
}
