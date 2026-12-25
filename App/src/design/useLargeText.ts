import { useWindowDimensions } from "react-native";

/** Past this text size of the phone, what stands side by side no longer fits: it goes one under the other. */
const LARGE_TEXT_SCALE = 1.35;

export function useLargeText(): boolean {
	return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
