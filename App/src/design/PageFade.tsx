import {
	ReactNode, useId
} from "react";
import {
	StyleSheet, useWindowDimensions, View
} from "react-native";
import Svg, {
	Defs, LinearGradient, Rect, Stop
} from "react-native-svg";
import { useColors } from "@/src/design/ThemeContext";

/** Behind what floats over the foot of a page: the page thins out from a little above it (`rise`), down to the plain ground. */
export function PageFade({
	rise, solidFrom, ground = "wash"
}: {
	rise: number;

	/** The share of the height from which nothing of the page is seen any more. */
	solidFrom: number;

	/** The ground of the page: a page to read lies on paper. */
	ground?: "wash" | "paper";
}): ReactNode {
	const colors = useColors();
	const gradientId = useId();

	// Its percentages are only read once: a tablet turned meanwhile would leave part of the page uncovered.
	const { width } = useWindowDimensions();
	return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: -rise }]}>
		<Svg key={width} width="100%" height="100%">
			<Defs>
				<LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
					<Stop offset={0} stopColor={colors[ground]} stopOpacity={0} />
					<Stop offset={solidFrom} stopColor={colors[ground]} stopOpacity={1} />
				</LinearGradient>
			</Defs>
			<Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
		</Svg>
	</View>;
}
