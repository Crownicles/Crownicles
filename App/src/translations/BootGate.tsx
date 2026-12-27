import React, {
	PropsWithChildren, useEffect, useState
} from "react";
import {
	ActivityIndicator, Text, View
} from "react-native";
import { Button } from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import {
	applyServerBundle, currentLanguage
} from "@/src/translations/i18nLoader";
import {
	loadTexts, usePhoneLanguage
} from "@/src/translations/LanguageChange";
import { i18n } from "@/src/translations/i18n";
import { RestApi } from "@/src/networking/RestApi";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { BlockingNotice } from "@/src/components/BlockingNotice";
import {
	APP_COMPATIBILITY_STATUSES, AppOutdatedStatus
} from "../../../WsPackets/src/AppCompatibility";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

type BootState = "loading" | "ready" | "error" | AppOutdatedStatus;

/** A version refused at the start is told as one refused while playing. */
const OUTDATED_STATES: Record<AppOutdatedStatus, AuthStateEnum> = {
	[APP_COMPATIBILITY_STATUSES.APP_OUTDATED]: AuthStateEnum.APP_OUTDATED,
	[APP_COMPATIBILITY_STATUSES.SERVER_OUTDATED]: AuthStateEnum.SERVER_OUTDATED
};

const useStyles = createStyles(colors => ({
	container: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.wash,
		padding: Theme.spacing.xl,
		gap: Theme.spacing.md
	},
	text: {
		fontFamily: Theme.fonts.regular,
		color: colors.ink,
		textAlign: "center"
	}
}));

function isOutdated(state: BootState): state is AppOutdatedStatus {
	return state in OUTDATED_STATES;
}

/** Settles on a mismatch between the app and the server, if there is one; a server that cannot tell is no reason to wait. */
async function checkCompatibility(onOutdated: (status: AppOutdatedStatus) => void): Promise<void> {
	const compatibility = await RestApi.getCompatibility();
	if (compatibility && compatibility !== APP_COMPATIBILITY_STATUSES.UP_TO_DATE) {
		onOutdated(compatibility);
	}
}

/** Loads the texts and checks the versions side by side: a mismatch outranks whatever the texts end up doing. */
function useBoot(): {
	state: BootState; retry: () => void;
} {
	// Navigating while the notice hides the routes remounts the whole root: a known refusal must not boot again.
	const [state, setState] = useState<BootState>(() => RestApi.knownIncompatibility() ?? "loading");
	const [retryCount, setRetryCount] = useState(0);
	useEffect((): () => void => {
		let active = true;
		const whileActive = (action: () => void): void => {
			if (active) {
				action();
			}
		};
		const settle = (next: BootState): void => whileActive(() => setState(previous => isOutdated(previous) ? previous : next));
		loadTexts(currentLanguage(), texts => whileActive(() => applyServerBundle(texts.bundle)))
			.then(() => settle("ready"))
			.catch((error: unknown) => {
				console.error("Failed to load translation bundle:", error);
				settle("error");
			});

		// Checked alongside the texts so a cached start is not delayed; a mismatch overrides it.
		checkCompatibility(status => whileActive(() => setState(status)))
			.catch(error => console.warn("Unexpected compatibility check failure:", error));
		return (): void => {
			active = false;
		};
	}, [retryCount]);
	return {
		state,
		retry: (): void => {
			setState("loading");
			setRetryCount(count => count + 1);
		}
	};
}

function BootNotice({
	message, button, onPress
}: {
	message: string; button: string; onPress: () => void;
}): React.ReactNode {
	const styles = useStyles();
	return <View style={styles.container}>
		<Text style={styles.text}>{i18n.t(message)}</Text>
		<Button variant="primary" onPress={onPress}>{i18n.t(button)}</Button>
	</View>;
}

function BootProgress(): React.ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.container}>
		<ActivityIndicator size="large" color={colors.ink} />
		<Text style={styles.text}>{i18n.t("app:boot.updating")}</Text>
	</View>;
}

export function BootGate({ children }: PropsWithChildren): React.ReactNode {
	const {
		state, retry
	} = useBoot();
	usePhoneLanguage();
	if (isOutdated(state)) {
		return <BlockingNotice state={OUTDATED_STATES[state]} onRetry={retry} />;
	}
	switch (state) {
		case "ready": return children;
		case "error": return <BootNotice message="app:boot.error" button="app:boot.retry" onPress={retry} />;
		default: return <BootProgress />;
	}
}
