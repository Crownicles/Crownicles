import React, {
	PropsWithChildren, useEffect, useState
} from "react";
import {
	ActivityIndicator, Text, View
} from "react-native";
import {
	AssetsManager, CachedBundle
} from "@/src/assets/AssetsManager";
import { Button } from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { i18n } from "@/src/translations/i18n";
import { RestApi } from "@/src/networking/RestApi";
import { openAppUpdate } from "@/src/navigation/AppUpdate";
import {
	APP_COMPATIBILITY_STATUSES, AppOutdatedStatus
} from "../../../WsPackets/src/AppCompatibility";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

type BootState = "loading" | "ready" | "error" | AppOutdatedStatus;

/** Only a server being updated can be waited out; an outdated app needs the store. */
const OUTDATED_NOTICES: Record<AppOutdatedStatus, {
	message: string; button: string; canRetry: boolean;
}> = {
	[APP_COMPATIBILITY_STATUSES.APP_OUTDATED]: {
		message: "app:boot.appOutdated", button: "app:boot.update", canRetry: false
	},
	[APP_COMPATIBILITY_STATUSES.SERVER_OUTDATED]: {
		message: "app:boot.serverOutdated", button: "app:boot.retry", canRetry: true
	}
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

/** Right after an update the cached texts lack the new ones: they only serve when the server cannot be reached. */
async function fetchTexts(cached: CachedBundle | null): Promise<CachedBundle> {
	try {
		return await AssetsManager.syncBundle("fr", cached);
	}
	catch (error) {
		if (cached) {
			return cached;
		}
		throw error;
	}
}

/** Hands over the texts to start with, then the refreshed ones when it started from those already on the device. */
async function loadTexts(onTexts: (texts: CachedBundle) => void): Promise<void> {
	const cached = await AssetsManager.loadCachedBundle("fr");
	if (!cached || !AssetsManager.isUpToApp(cached)) {
		onTexts(await fetchTexts(cached));
		return;
	}
	onTexts(cached);
	AssetsManager.syncBundle("fr", cached)
		.then(onTexts)
		.catch(error => console.warn("Failed to revalidate cached translation bundle:", error));
}

function isOutdated(state: BootState): state is AppOutdatedStatus {
	return state in OUTDATED_NOTICES;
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
		loadTexts(texts => whileActive(() => applyServerBundle(texts.bundle)))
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
	message, button, onPress, testID
}: {
	message: string; button: string; onPress: () => void; testID?: string;
}): React.ReactNode {
	const styles = useStyles();
	return <View style={styles.container} testID={testID}>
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
	if (isOutdated(state)) {
		const notice = OUTDATED_NOTICES[state];
		return <BootNotice message={notice.message} button={notice.button} onPress={notice.canRetry ? retry : openAppUpdate} testID="boot-outdated" />;
	}
	switch (state) {
		case "ready": return children;
		case "error": return <BootNotice message="app:boot.error" button="app:boot.retry" onPress={retry} />;
		default: return <BootProgress />;
	}
}
