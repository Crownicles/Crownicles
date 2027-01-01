import {
	ReactNode, useState
} from "react";
import { AppIcons } from "@/src/AppIcons";
import { Toast } from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { i18n } from "@/src/translations/i18n";

const EMBLEM_SIZE = 24;

/** Why a dimmed tab does not open, said once per press. */
export function KnockedOutToast({ asked }: { asked: number }): ReactNode {
	// The presses of an earlier fall have been answered: only those from here on are.
	const [told, setTold] = useState(asked);
	return asked > told
		? <Toast
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("effects.dead")} size={EMBLEM_SIZE} />}
			title={i18n.t("app:death.title")}
			subtitle={i18n.t("app:death.locked")}
			onDismiss={(): void => setTold(asked)}
		/>
		: null;
}
