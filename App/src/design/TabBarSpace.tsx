import {
	createContext, ReactNode, useContext
} from "react";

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
