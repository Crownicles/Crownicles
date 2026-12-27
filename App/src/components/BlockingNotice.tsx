import {
	ReactNode, useEffect, useEffectEvent
} from "react";
import {
	AppState, View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcons } from "@/src/AppIcons";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import {
	FarewellEmblem, FarewellPage, useMotionLoop
} from "@/src/design/Farewell";
import {
	Download, RotateCcw
} from "@/src/design/FightIcons";
import {
	Button, ButtonRow, Screen
} from "@/src/design/Primitives";
import { ActionBanner } from "@/src/design/Sections";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { i18n } from "@/src/translations/i18n";
import { openAppUpdate } from "@/src/navigation/AppUpdate";

const EMBLEM_EMOJI_SIZE = 56;
const EMBLEM_BREATH_MS = 2_600;

const useStyles = createStyles(colors => ({ page: {
	flex: 1, backgroundColor: colors.wash
} }));

type Notice = {
	icon: string;

	/** Drawn before the first texts and icons of the server ever came. */
	fallbackEmoji: string;
	texts: string;
	description: string;
	canRetry: boolean;
	canUpdate: boolean;
	canLeave: boolean;
};

/** A protocol mismatch cannot be retried away when the app is the one behind: the notice leads to the store then. */
const NOTICES: Partial<Record<AuthStateEnum, Notice>> = {
	[AuthStateEnum.CONNECTION_ERROR]: {
		icon: "quests.icon", fallbackEmoji: "🧭", texts: "unreachable", description: "app:common.connectionError", canRetry: true, canUpdate: false, canLeave: true
	},
	[AuthStateEnum.APP_OUTDATED]: {
		icon: "announcements.gift", fallbackEmoji: "🎁", texts: "appOutdated", description: "app:boot.appOutdated", canRetry: false, canUpdate: true, canLeave: false
	},
	[AuthStateEnum.SERVER_OUTDATED]: {
		icon: "other.gear", fallbackEmoji: "⚙️", texts: "serverOutdated", description: "app:boot.serverOutdated", canRetry: true, canUpdate: false, canLeave: false
	}
};

export function isBlocking(state: AuthStateEnum): boolean {
	return NOTICES[state] !== undefined;
}

/** Coming back to the app is often how the player checks whether the game is back: it tries again by itself. */
function useRetryOnReturn(enabled: boolean, retry: () => void): void {
	const tryAgain = useEffectEvent(retry);
	useEffect(() => {
		if (!enabled) {
			return undefined;
		}
		let away = false;
		const subscription = AppState.addEventListener("change", next => {
			if (next === "active" && away) {
				tryAgain();
			}
			away = next === "background";
		});
		return (): void => subscription.remove();
	}, [enabled]);
}

/** Drawn instead of the whole app when the game cannot be reached: leaving the session is offered, so it never traps the player. */
export function BlockingNotice({
	state, onRetry, onLeave
}: {
	state: AuthStateEnum;
	onRetry: () => void;

	/** Only for a notice that can be left. */
	onLeave?: () => void;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const insets = useSafeAreaInsets();
	const breath = useMotionLoop(EMBLEM_BREATH_MS, true);
	const notice = NOTICES[state];
	useRetryOnReturn(notice?.canRetry ?? false, onRetry);
	if (!notice) {
		return null;
	}
	return <View style={[styles.page, { paddingTop: insets.top }]}><Screen>
		<FarewellPage
			emblem={<FarewellEmblem pulse={breath} haloColor={colors.goldWash}>
				<TwemojiIcon emoji={AppIcons.getIconOrNull(notice.icon) ?? notice.fallbackEmoji} size={EMBLEM_EMOJI_SIZE} />
			</FarewellEmblem>}
			eyebrow={i18n.t(`app:boot.notices.${notice.texts}.eyebrow`)}
			eyebrowColor={colors.goldInk}
			title={i18n.t(`app:boot.notices.${notice.texts}.title`)}
			description={i18n.t(notice.description)}
		/>
		{notice.canRetry ? <ActionBanner icon={RotateCcw} label={i18n.t("app:common.reconnect")} onPress={onRetry} /> : null}
		{notice.canUpdate ? <ActionBanner icon={Download} label={i18n.t("app:boot.update")} onPress={openAppUpdate} /> : null}
		{notice.canLeave && onLeave ? <ButtonRow><Button onPress={onLeave}>{i18n.t("app:common.logout")}</Button></ButtonRow> : null}
	</Screen></View>;
}
