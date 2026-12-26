import {
	type Href, useLocalSearchParams, useRouter, useSegments
} from "expo-router";
import {
	isJourneyTab, JOURNEY_TABS, JourneyTab
} from "@/src/journey/Journey";

/** The search parameter that carries the tab a page of another tab was opened from. */
export const FROM_TAB_PARAM = "fromTab";

/** The page a tab opens on. */
export function tabHome(tab: string): Href {
	return tab === JOURNEY_TABS.ADVENTURE ? "/" : `/${tab}` as Href;
}

function currentTab(segments: string[]): JourneyTab {
	return segments.find((segment): segment is JourneyTab => isJourneyTab(segment)) ?? JOURNEY_TABS.ADVENTURE;
}

/** Opens a page of another tab, which going back leaves for the tab the player comes from. */
export function useOpenOtherTabPage(): (pathname: string) => void {
	const router = useRouter();
	const from = currentTab(useSegments());
	return pathname => router.navigate({
		pathname, params: { [FROM_TAB_PARAM]: from }
	} as Href, { withAnchor: true });
}

/**
 * The way out of a page of a tab: the tab it was opened from, else the page under it, else the home of its own tab. Never the
 * back of the router across tabs: it empties the stack of the tab being left while the pager slides, and the page reached
 * then stays blank.
 */
export function useLeaveTabPage(tab: JourneyTab): () => void {
	const router = useRouter();
	const from = useLocalSearchParams()[FROM_TAB_PARAM];
	return () => {
		if (isJourneyTab(from) && from !== tab) {
			router.navigate(tabHome(from));
		}
		else if (router.canDismiss()) {
			router.back();
		}
		else { router.replace(tabHome(tab)); }
	};
}
