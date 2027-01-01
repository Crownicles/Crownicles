import {
	ReactNode, useState
} from "react";
import { BIG_EVENT_END_POSSIBILITY_ID } from "ws-packets/src/fromServer/collectors";
import { eventSilence } from "@/src/collectors/EventSilence";
import { Clock3 } from "@/src/design/FightIcons";
import {
	Notice, NOTICE_TONES
} from "@/src/design/Sections";
import { i18n } from "@/src/translations/i18n";

/** Said above whatever came of a countdown the player let run out. */
export function TimeUp(): ReactNode {
	return <Notice tone={NOTICE_TONES.WARNING} icon={Clock3} title={i18n.t("app:collector.timeUp.title")} testID="event-time-up">{i18n.t("app:collector.timeUp.text")}</Notice>;
}

/** Above the story of an event nobody answered: without it, the player would take its end for the effect of a choice. */
export function TimeUpNotice({
	possibilityId, drawnAtRandom = false
}: {
	possibilityId: string;

	/** An affection chose for the player: the time had nothing to do with it. */
	drawnAtRandom?: boolean;
}): ReactNode {
	const [silent] = useState(eventSilence.isKept);
	if (!silent || drawnAtRandom || possibilityId !== BIG_EVENT_END_POSSIBILITY_ID) {
		return null;
	}
	return <TimeUp />;
}
