import {
	AccessibilityProps, Platform
} from "react-native";

/**
 * One answer among several, only one of which is in force. React Native speaks the radio role of iOS, and its
 * checked state, in English whatever the language: there it is a button, selected or not, as in the system's own lists.
 */
export function choiceRole(selected: boolean, state: {
	disabled?: boolean; busy?: boolean;
} = {}): Pick<AccessibilityProps, "accessibilityRole" | "accessibilityState"> {
	return Platform.OS === "ios"
		? {
			accessibilityRole: "button",
			accessibilityState: {
				...state, selected
			}
		}
		: {
			accessibilityRole: "radio",
			accessibilityState: {
				...state, checked: selected
			}
		};
}
