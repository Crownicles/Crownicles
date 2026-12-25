import { Image } from "expo-image";
import twemoji from "@twemoji/api";
import {
	ReactElement, useEffect, useState
} from "react";
import { StyleSheet } from "react-native";
import { TWEMOJI_ASSETS } from "@/src/design/TwemojiAssets";

const TWEMOJI_ASSET_BASE_URL = "https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg";

/** How long before each new try at a drawing that did not download. */
const RETRY_DELAYS_MS = [
	1_000,
	4_000,
	15_000,
	60_000
] as const;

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
	emoji, size, opacity = 1, verticalOffset = 0
}: {
	emoji: string;
	size: number;
	opacity?: number;
	verticalOffset?: number;
}): ReactElement {
	const {
		attempt, failed
	} = useRetries();
	return (
		<Image
			key={attempt}
			accessibilityRole="image"
			accessibilityLabel={emoji}
			contentFit="contain"
			cachePolicy="memory-disk"
			source={twemojiSource(emoji)}
			onError={failed}
			style={[
				styles.icon, {
					width: size, height: size, opacity, transform: [{ translateY: verticalOffset }]
				}
			]}
		/>
	);
}
