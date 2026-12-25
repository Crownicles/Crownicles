import { useWindowDimensions } from "react-native";
import { Theme } from "@/src/design/Theme";

/** From this width on, the tabs stand on the side with their names instead of floating over the foot of the page. */
const RAIL_FROM = 700;

/** From this width on, there is room for a page and what it opens, side by side. */
const PANES_FROM = 1_000;

export const RAIL_WIDTH = 232;

/** A line of text stays easy to follow, and a row keeps its value within sight of its name. */
export const CONTENT_WIDTH = 640 + Theme.spacing.xl * 2;

/** What interrupts the player is read at once, in the middle of the screen. */
export const WINDOW_WIDTH = 460;
export const SHEET_WIDTH = 600;

export type Layout = {

	/** The tabs stand on the side. */
	rail: boolean;

	/** What a page opens is shown beside it rather than over it. */
	panes: boolean;
};

export function layoutOf(width: number): Layout {
	return {
		rail: width >= RAIL_FROM, panes: width >= PANES_FROM
	};
}

/** The room the window has, a phone or a tablet, upright or on its side: only the width decides. */
export function useLayout(): Layout {
	return layoutOf(useWindowDimensions().width);
}
