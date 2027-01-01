import {
	ColorScheme, THEME_PREFERENCES
} from "@/src/design/ThemePreference";

const LIGHT_COLORS = {
	ink: "#0B0B0C",
	muted: "#6E6E73",
	faint: "#8A8A90",
	paper: "#FFFFFF",
	wash: "#F4F4F5",
	line: "#E6E6E8",
	overlay: "rgba(11,11,12,0.35)",
	shadow: "#0B0B0C",
	gold: "#C8963C",
	red: "#D2504B",
	green: "#3F9A5C",
	blue: "#2F6FD0",
	violet: "#6C56C8",

	/** The accents as text: dark enough to be read small on a page, a card or their own tint, where the plain ones only fill bars and icons. */
	goldInk: "#8A6117",
	redInk: "#BE3E39",
	greenInk: "#2F7D49",
	blueInk: "#285FB5",

	/** A second line written on ink, as in the dark banners and toasts. */
	mutedOnInk: "#A1A1A8",

	/** Behind what is selected, black whatever the theme, and the text it carries. */
	selection: "#0B0B0C",
	selectionInk: "#FFFFFF",

	/** Tints behind a gain, a loss or the player's own doing, light enough for the text they carry. */
	greenWash: "#EAF5EE",
	redWash: "#FCF1F0",
	goldWash: "#F8EFDD",
	blueWash: "#ECF2FC"
};

export type Palette = typeof LIGHT_COLORS;

/** A colour named by its role, resolved against the palette in use when it is drawn. */
export type PaletteColor = keyof Palette;

/** A colour of its own, the same whatever the theme. */
export type HexColor = `#${string}`;

/** What a drawing may be tinted with: a role that follows the theme, or a fixed colour. */
export type Tint = PaletteColor | HexColor;

/** The same roles at night: ink turns to light text, paper to the raised surface, accents lifted for contrast. */
const DARK_COLORS: Palette = {
	ink: "#F2F2F3",
	muted: "#A1A1A8",
	faint: "#7E7E86",
	paper: "#1C1C20",
	wash: "#101012",
	line: "#2E2E34",
	overlay: "rgba(0,0,0,0.6)",
	shadow: "#000000",
	gold: "#DDAE55",
	red: "#E8716C",
	green: "#5DBE7B",
	blue: "#6A9BEA",
	violet: "#9A87EA",
	goldInk: "#DDAE55",
	redInk: "#E8716C",
	greenInk: "#5DBE7B",
	blueInk: "#6A9BEA",
	mutedOnInk: "#6E6E73",
	selection: "#000000",
	selectionInk: "#FFFFFF",
	greenWash: "#17291E",
	redWash: "#321B1A",
	goldWash: "#2D2414",
	blueWash: "#18253A"
};

export const PALETTES: Record<ColorScheme, Palette> = {
	[THEME_PREFERENCES.LIGHT]: LIGHT_COLORS,
	[THEME_PREFERENCES.DARK]: DARK_COLORS
};

/** The logo's colours, the same in both themes: what an image shared outside the app carries. */
export const BRAND_COLORS = {
	terracotta: "#B95E4B",
	terracottaDeep: "#7E3A2C",
	goldLight: "#F4D493",
	cream: "#FBF1E1",
	white: "#FFFFFF",

	/** A pane of light over the card, behind an emblem. */
	glass: "rgba(255,255,255,0.14)",

	/** Dark enough under a shared card for white text in both themes. */
	scrim: "rgba(0,0,0,0.72)"
} as const;

/** A shared card's backdrop, from top to bottom, and the light its frame, ring and figures catch. */
export type MomentPalette = {
	top: HexColor; bottom: HexColor; accent: HexColor;
};

/** The logo's tints by default; a mythical find shines like its gem. */
export const MOMENT_PALETTES = {
	brand: {
		top: BRAND_COLORS.terracotta, bottom: BRAND_COLORS.terracottaDeep, accent: BRAND_COLORS.goldLight
	},
	mythicItem: {
		top: "#7A3FE0", bottom: "#1B1446", accent: "#A8F0FF"
	}
} as const satisfies Record<string, MomentPalette>;

/** A boss record takes the colours of the boss's lair, keyed by monster id. */
export const BOSS_MOMENT_PALETTES: Readonly<Partial<Record<string, MomentPalette>>> = {
	magmaTitan: {
		top: "#E2531B", bottom: "#3A0905", accent: "#FFC266"
	},
	maleIceDragon: {
		top: "#3F86C2", bottom: "#0A2342", accent: "#D6F1FF"
	},
	femaleIceDragon: {
		top: "#6A84D6", bottom: "#1B1648", accent: "#E4E9FF"
	},
	kraken: {
		top: "#0E7C7B", bottom: "#03201F", accent: "#7EF2D8"
	},
	leviathan: {
		top: "#1F4E9C", bottom: "#050A24", accent: "#8EC5FF"
	}
};

/**
 * Style tokens taken from `App/mockups/mobile.html`. A screen declares no colour and no spacing of
 * its own: it composes these. Colours come from `useColors()`, since the palette follows the theme live.
 */
/**
 * How far the system's large text may grow where the frame cannot follow: the tab bar, the chips and the tiles.
 * Everywhere else, the text takes the size the player asked for.
 */
export const FIXED_FRAME_TEXT_SCALE = 1.3;

export const Theme = {
	fonts: {
		regular: "Inter_400Regular",
		medium: "Inter_500Medium",
		semiBold: "Inter_600SemiBold",
		bold: "Inter_700Bold",
		extraBold: "Inter_800ExtraBold"
	},
	spacing: {
		xs: 4,
		sm: 8,
		md: 12,
		lg: 14,
		xl: 18,
		xxl: 24,
		headerGap: 5,
		titleGap: 6,
		sectionGap: 22,
		sectionActionGap: 9,
		noteVertical: 11,
		buttonHorizontal: 20,
		quickActionVertical: 11,
		noticeGap: 11,
		vitalsBottom: 8,
		walletBottom: 10,
		chipVertical: 5,
		chipHorizontal: 10,
		screenTop: 16,
		screenBottom: 26
	},
	dimensions: {
		itemHeight: 80,
		itemMinHeight: 68,

		/** The least a finger needs to press without missing. */
		touchTarget: 44,

		/** A row with a name only, no emblem nor caption: a settings line. */
		compactRowMinHeight: 52,

		/** An answer to an event, and the disc holding its emoji. */
		choiceMinHeight: 56,
		choiceEmblem: 36,
		choiceScenery: 84,
		actionButtonMinWidth: 60,
		headerIcon: 24,
		travelTrackHeight: 5,
		vitalBarHeight: 5,
		quickActionHeight: 72,
		quickActionIcon: 19,

		/** The game emoji opening a row of a list. */
		rowEmblem: 26
	},
	radius: 14,
	pillRadius: 999,
	fontSize: {
		eyebrow: 11.5,
		note: 12.5,
		body: 13.5,
		bodySmall: 13,

		/** The one long-form text of the app: the game's own prose, which needs more room than a label. */
		story: 14.5,

		/** The same prose when a few lines of it have the page to themselves. */
		shortStory: 16.5,
		caption: 12,
		sectionHeader: 15.5,
		title: 18,
		hero: 25,
		rowTitle: 14,
		rowSubtitle: 12.5,
		button: 14.5,
		vitalLabel: 11,
		chevron: 22
	},
	lineHeight: {
		eyebrow: 16,
		note: 18,
		body: 20,
		bodySmall: 18,
		story: 22,
		shortStory: 25,
		hero: 29,
		heroSubtitle: 20,
		rowSubtitle: 17,
		tabLabel: 14
	},

	/**
	 * React Native takes absolute points where the mockup uses em, so these are already converted.
	 */
	letterSpacing: {
		hero: -0.9,
		sectionHeader: -0.3,
		eyebrow: 0.9,
		vitalLabel: -0.11,
		chip: -0.12
	}
} as const;
