import {
	createContext, ReactNode, useContext
} from "react";

/** The page already thins out this far above the room the tab bar takes: what floats over the page stays clear of it. */
export const TAB_BAR_FADE_RISE = 24;

const TabBarSpaceContext = createContext(0);

/** The tab bar floats over the pages: each keeps this much room at its foot, so its last line can scroll clear of the bar. */
export function TabBarSpaceProvider({
	space, children
}: {
	space: number; children: ReactNode;
}): ReactNode {
	return <TabBarSpaceContext.Provider value={space}>{children}</TabBarSpaceContext.Provider>;
}

/** How much of the foot of the page the tab bar covers; nothing outside the tabs. */
export function useTabBarSpace(): number {
	return useContext(TabBarSpaceContext);
}
