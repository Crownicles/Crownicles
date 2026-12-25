import { ReactNode } from "react";
import {
	type Href, Stack, useRoute, useRouter
} from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { useLayout } from "@/src/design/Layout";
import {
	PaneStep, SplitView
} from "@/src/design/SplitView";

/** Whether the stack of the tab only holds the screen it stands on. */
function useStackAtHome(): boolean {
	const { key } = useRoute();
	return useNavigationState(tabs => {
		const pages = tabs.routes.find(route => route.key === key)?.state;
		return (pages?.index ?? (pages?.routes.length ?? 1) - 1) === 0;
	});
}

/**
 * The pages of a tab: a real stack, so they get the native back gesture. On a tablet the home of the tab stands on its own,
 * and the stack holds what it opens: beside it, or over it when the tablet is upright. Both stay where they are in the tree,
 * so that turning the tablet loses nothing.
 */
export function TabStack({ home }: { home: ReactNode }): ReactNode {
	const { rail } = useLayout();
	const atHome = useStackAtHome();
	const stack = <Stack screenOptions={({ navigation }) => ({
		headerShown: false,
		animation: rail ? "none" : "default",

		// Under the first page is what stands beside the home, not the home the gesture would seem to uncover.
		gestureEnabled: !rail || (navigation.getState()?.index ?? 0) > 1
	})} />;
	return <SplitView main={rail ? home : null} detail={stack} resting={rail && atHome} />;
}

/** The screen the stack of a tab stands on: the home itself on a phone, the page shown by default beside it on a tablet. */
export function TabHome({
	home, beside
}: {
	home: ReactNode; beside: ReactNode;
}): ReactNode {
	return useLayout().rail ? beside : home;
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
