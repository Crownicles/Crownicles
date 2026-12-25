import {
	createContext, ReactNode, useContext
} from "react";
import { View } from "react-native";
import { useLayout } from "@/src/design/Layout";
import { CoveredPage } from "@/src/design/CoveredPage";
import { createStyles } from "@/src/design/ThemeContext";

/**
 * The page keeps the width of a phone; what it opens takes the rest. No minimum width: the layout engine would start from
 * it before sharing what is left, and the page would always reach its maximum.
 */
const MAIN_PANE = {
	share: 0.45, maxWidth: 480
} as const;

const useStyles = createStyles(colors => ({
	root: { flex: 1 },
	sideBySide: { flexDirection: "row" },
	main: { flex: 1 },
	mainPane: {
		flex: MAIN_PANE.share, maxWidth: MAIN_PANE.maxWidth, borderRightWidth: 1, borderRightColor: colors.line
	},
	detailPane: { flex: 1 - MAIN_PANE.share },
	resting: { display: "none" },
	over: {
		position: "absolute", top: 0, right: 0, bottom: 0, left: 0
	}
}));

const PaneRoot = createContext(false);

/** Whether the page is the one a pane stands on: nothing is under it, so it offers no way back. */
export function usePaneRoot(): boolean {
	return useContext(PaneRoot);
}

/** A page opened from a pane over the one it shows, which going back returns to. */
export function PaneStep({
	root, children
}: {
	root: boolean; children: ReactNode;
}): ReactNode {
	return <PaneRoot.Provider value={root}>{children}</PaneRoot.Provider>;
}

/**
 * A page and what it opens: one over the other on a phone, side by side once the screen is wide enough. Both stay in the
 * same place in the tree, so turning a tablet keeps what is open and what is being typed.
 */
export function SplitView({
	main, detail, placeholder, nested = false, resting = false
}: {
	main: ReactNode;

	/** What the page opened, or nothing. */
	detail: ReactNode;

	/** What the second pane shows meanwhile; without it, the page takes the whole width until it opens something. */
	placeholder?: ReactNode;

	/** The detail was itself opened from another one: its way back stays. */
	nested?: boolean;

	/** The detail only holds what stands beside the page: over it, it waits out of sight, with what was typed in it. */
	resting?: boolean;
}): ReactNode {
	const styles = useStyles();
	const { panes } = useLayout();
	const aside = detail ?? (panes ? placeholder : null);
	const sideBySide = panes && Boolean(aside);
	const hidden = !panes && resting;
	return <View style={[styles.root, sideBySide && styles.sideBySide]}>
		<View style={sideBySide ? styles.mainPane : styles.main}>
			<CoveredPage covered={!panes && !hidden && Boolean(detail)}>{main}</CoveredPage>
		</View>
		{aside
			? <View pointerEvents="box-none" style={[sideBySide ? styles.detailPane : styles.over, hidden && styles.resting]}>
				<PaneRoot.Provider value={sideBySide && !nested}>{aside}</PaneRoot.Provider>
			</View>
			: null}
	</View>;
}
