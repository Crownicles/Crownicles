import { ReactNode } from "react";
import { Screen } from "@/src/design/Primitives";
import {
	BackButton, Standing
} from "@/src/design/Sections";
import { usePaneRoot } from "@/src/design/SplitView";
import { useLeavePage } from "@/src/design/PageSlide";
import { SwipeBack } from "@/src/design/SwipeBack";
import { i18n } from "@/src/translations/i18n";

function LeaveButton({ label }: { label: string }): ReactNode {
	return <BackButton label={label} onClose={useLeavePage()} />;
}

/**
 * The one page of the app, pushed over the screen it opens from: the back button, a heading of the
 * page's choosing (a title, or the journal entry a merchant greets with), then what the page holds.
 */
export function Page({
	onClose, backLabel, heading, overlay, held = false, reading = false, children
}: {
	onClose: () => void;
	backLabel?: string;

	/** Opens on a story: the page is white, as for every event. */
	reading?: boolean;
	heading?: ReactNode;
	overlay?: boolean;

	/** The page cannot be left for now. */
	held?: boolean;
	children: ReactNode;
}): ReactNode {
	const paneRoot = usePaneRoot();

	// Beside the page it was opened from, there is nothing to uncover.
	return <SwipeBack onClose={onClose} still={paneRoot} held={held} {...overlay ? { overlay } : {}}>
		<Screen reading={reading}>
			{paneRoot ? null : <LeaveButton label={backLabel ?? i18n.t("app:common.back")} />}
			{heading}
			{children}
		</Screen>
	</SwipeBack>;
}

export function DetailScreen({
	title, eyebrow, onClose, overlay, children
}: {
	title: string; eyebrow: string; onClose: () => void; overlay?: boolean; children: ReactNode;
}): ReactNode {
	return <Page onClose={onClose} heading={<Standing caption={eyebrow} title={title} />} {...overlay ? { overlay } : {}}>{children}</Page>;
}
