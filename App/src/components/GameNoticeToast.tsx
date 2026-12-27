import { ReactNode } from "react";
import { soundOfNotice } from "@/src/audio/FoundSounds";
import { useAnnouncementTurn } from "@/src/components/useToastTurn";
import {
	ActionBanner, QuestionSheet, Toast
} from "@/src/design/Sections";
import { Check } from "@/src/design/FightIcons";
import { Story } from "@/src/design/Story";
import { i18n } from "@/src/translations/i18n";
import { GAME_NOTICES } from "ws-packets/src/fromServer/common/GameNoticeRes";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	islandFaintStory, noticeText
} from "@/src/display/GameNotices";
import {
	gameNoticeStore, useGameNotice
} from "@/src/store/GameNoticeStore";

const TOAST_EMBLEM_SIZE = 24;

/** Tells what an action brought on the side: a new pet, a guild level, missions that ran out of time. */
export function GameNoticeToast(): ReactNode {
	const notice = useGameNotice();
	const myTurn = useAnnouncementTurn();
	if (!notice || !myTurn) {
		return null;
	}
	const {
		icon, title, subtitle
	} = noticeText(notice);
	const settle = (): void => gameNoticeStore.settle([notice]);

	// It ends the expedition and moves the player to another shore: too much for a line that goes away by itself.
	if (notice.type === GAME_NOTICES.ISLAND_FAINTED) {
		return <QuestionSheet title={title} emblem={<TwemojiIcon emoji={icon} size={TOAST_EMBLEM_SIZE} />} onClose={settle} testID="island-fainted">
			<Story>{islandFaintStory(notice)}</Story>
			<ActionBanner icon={Check} label={i18n.t("app:common.continue")} onPress={settle} />
		</QuestionSheet>;
	}
	return <Toast
		emblem={<TwemojiIcon emoji={icon} size={TOAST_EMBLEM_SIZE} />}
		title={title}
		subtitle={subtitle}
		sound={soundOfNotice(notice)}
		onDismiss={settle}
	/>;
}
