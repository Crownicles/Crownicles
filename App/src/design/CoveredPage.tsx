import { ReactNode } from "react";
import {
	StyleSheet, View
} from "react-native";

const styles = StyleSheet.create({
	page: { flex: 1 }, over: StyleSheet.absoluteFill
});

/**
 * A page another one may be laid over. Covered, it is still drawn for the back gesture to uncover it,
 * but a screen reader must not go through what the player cannot see.
 */
export function CoveredPage({
	covered, over = false, children
}: {
	covered: boolean;

	/** Laid itself over another one. */
	over?: boolean;
	children: ReactNode;
}): ReactNode {
	return <View
		style={over ? styles.over : styles.page}
		accessibilityElementsHidden={covered}
		importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
	>{children}</View>;
}
