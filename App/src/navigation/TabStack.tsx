import { ReactNode } from "react";
import {
	type Href, Stack, useRouter
} from "expo-router";
import { useLayout } from "@/src/design/Layout";
import {
	PaneStep, SplitView
} from "@/src/design/SplitView";

/**
 * The pages of a tab: a real stack, so they get the native back gesture. On a wide screen the home of the tab stays on
 * the left and the stack shows beside it what the home opens.
 */
export function TabStack({ home }: { home: ReactNode }): ReactNode {
	const { panes } = useLayout();
	const stack = <Stack screenOptions={{
		headerShown: false, animation: panes ? "none" : "default"
	}} />;
	return <SplitView main={panes ? home : null} detail={stack} />;
}

/** The screen the stack of a tab stands on: the home itself on a phone, the page shown by default beside it otherwise. */
export function TabHome({
	home, beside
}: {
	home: ReactNode; beside: ReactNode;
}): ReactNode {
	return useLayout().panes ? beside : home;
}

/** A page of its own stack, opened over another one: its way back stays, even beside the home of the tab. */
export function StackedPage({ children }: { children: ReactNode }): ReactNode {
	return <PaneStep root={false}>{children}</PaneStep>;
}

/**
 * Opens a page from the home of a tab. Beside it, the page takes the place of those already open rather than piling up on
 * them; the home stays under it, so that going back still leads there once the tablet is turned.
 */
export function useOpenTabPage(): (page: Href) => void {
	const router = useRouter();
	const { panes } = useLayout();
	return page => {
		if (panes && router.canDismiss()) {
			router.dismissAll();
		}
		router.push(page);
	};
}
