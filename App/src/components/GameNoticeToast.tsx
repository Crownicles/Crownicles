import { ReactNode } from "react";
import { soundOfNotice } from "@/src/audio/FoundSounds";
import { useAnnouncementTurn } from "@/src/components/useToastTurn";
import { Toast } from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { noticeText } from "@/src/display/GameNotices";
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
	return <Toast
		emblem={<TwemojiIcon emoji={icon} size={TOAST_EMBLEM_SIZE} />}
		title={title}
		subtitle={subtitle}
		sound={soundOfNotice(notice)}
		onDismiss={(): void => gameNoticeStore.settle([notice])}
	/>;
}
