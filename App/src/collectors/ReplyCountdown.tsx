import { ReactNode } from "react";
import { View } from "react-native";
import { Note } from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const SPOKEN_STEP_SECONDS = 10;

function remainingTime(seconds: number): string {
	if (seconds < SECONDS_PER_MINUTE) {
		return i18n.t("app:battle.seconds", { seconds });
	}
	const totalMinutes = Math.floor(seconds / SECONDS_PER_MINUTE);
	const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
	const minutes = totalMinutes % MINUTES_PER_HOUR;
	if (hours === 0) {
		return i18n.t("app:adventure.duration.shortMinutes", { count: minutes });
	}
	return minutes === 0
		? i18n.t("app:adventure.duration.hours", { count: hours })
		: i18n.t("app:adventure.duration.hoursMinutes", {
			hours, minutes: String(minutes).padStart(2, "0")
		});
}

/** The second under way is already spent, and what is left is rounded down: the player never counts on time the server does not give. */
export function replyTimeLeft(secondsLeft: number): string {
	return i18n.t("app:collector.timeLeft", { time: remainingTime(Math.max(0, secondsLeft - 1)) });
}

/** The same for a screen reader, which would otherwise be handed a new text every second of the last minute. */
export function spokenReplyTimeLeft(secondsLeft: number): string {
	const seconds = Math.max(0, secondsLeft - 1);
	return i18n.t("app:collector.timeLeft", { time: remainingTime(seconds < SECONDS_PER_MINUTE ? Math.floor(seconds / SPOKEN_STEP_SECONDS) * SPOKEN_STEP_SECONDS : seconds) });
}

/** How long the player still has to answer, or why it is too late to. */
export function ReplyCountdown({
	secondsLeft, pending = false
}: {
	secondsLeft: number; pending?: boolean;
}): ReactNode {
	if (pending) {
		return <Note>{i18n.t("app:collector.answering")}</Note>;
	}
	return secondsLeft === 0
		? <Note>{i18n.t("app:collector.expired")}</Note>
		: <View accessible accessibilityLabel={spokenReplyTimeLeft(secondsLeft)}><Note>{replyTimeLeft(secondsLeft)}</Note></View>;
}
