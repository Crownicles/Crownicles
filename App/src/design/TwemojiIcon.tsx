import { Image } from "expo-image";
import twemoji from "@twemoji/api";
import {
	ReactElement, useEffect, useState
} from "react";
import { StyleSheet } from "react-native";
import { useTheme } from "@/src/design/ThemeContext";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";
import { TWEMOJI_ASSETS } from "@/src/design/TwemojiAssets";

const TWEMOJI_ASSET_BASE_URL = "https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg";

/** How long before each new try at a drawing that did not download. */
const RETRY_DELAYS_MS = [
	1_000,
	4_000,
	15_000,
	60_000
] as const;

const DARK_BROWN = "#C1694F";
const DARK_GREY = "#8899A6";

/** Drawings made of a single dark color, which the night theme would swallow: they take a lighter one there. */
const NIGHT_TINTS: Readonly<Record<string, string>> = {
	"1f43e": DARK_BROWN,
	"1f463": DARK_BROWN,
	"1f577": DARK_GREY,
	"1f51a": DARK_GREY,
	"2716": DARK_GREY,
	"2734": DARK_GREY,
	"27b0": DARK_GREY,
	"26ab": DARK_GREY,
	"2b1b": DARK_GREY
};

const styles = StyleSheet.create({
	icon: { flexShrink: 0 }
});

function twemojiName(emoji: string): string {
	return twemoji.convert.toCodePoint(emoji.includes("\u200D") ? emoji : emoji.replace(/\uFE0F/gu, ""));
}

export function twemojiAssetUrl(emoji: string): string {
	return `${TWEMOJI_ASSET_BASE_URL}/${twemojiName(emoji)}.svg`;
}

/** The drawing shipped with the app; one the server added since then, or a player wrote, is downloaded. */
export function twemojiSource(emoji: string): number | string {
	return TWEMOJI_ASSETS[twemojiName(emoji)]?.() ?? twemojiAssetUrl(emoji);
}

/** Tries again a drawing that failed to download, a little later each time: left alone, it would stay empty. */
function useRetries(): {
	attempt: number; failed: () => void;
} {
	const [attempt, setAttempt] = useState(0);
	const [waiting, setWaiting] = useState(false);
	useEffect(() => {
		if (!waiting) {
			return undefined;
		}
		const retry = setTimeout(() => {
			setWaiting(false);
			setAttempt(count => count + 1);
		}, RETRY_DELAYS_MS[attempt]);
		return (): void => clearTimeout(retry);
	}, [waiting, attempt]);
	return {
		attempt, failed: (): void => setWaiting(attempt < RETRY_DELAYS_MS.length)
	};
}

export function TwemojiIcon({
	emoji, size, opacity = 1, verticalOffset = 0, onColour = false
}: {
	emoji: string;
	size: number;
	opacity?: number;
	verticalOffset?: number;

	/** Drawn on a full color, light in the night theme too: the dark drawings show there as they are. */
	onColour?: boolean;
}): ReactElement {
	const {
		attempt, failed
	} = useRetries();
	const { scheme } = useTheme();
	const tint = scheme === THEME_PREFERENCES.DARK && !onColour ? NIGHT_TINTS[twemojiName(emoji)] : undefined;
	return (
		<Image
			key={attempt}
			accessibilityRole="image"
			accessibilityLabel={emoji}
			contentFit="contain"
			cachePolicy="memory-disk"
			source={twemojiSource(emoji)}
			{...tint ? { tintColor: tint } : {}}
			onError={failed}
			style={[
				styles.icon, {
					width: size, height: size, opacity, transform: [{ translateY: verticalOffset }]
				}
			]}
		/>
	);
}
