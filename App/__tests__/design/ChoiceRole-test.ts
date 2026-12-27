import { Platform } from "react-native";
import { choiceRole } from "@/src/design/ChoiceRole";

describe("one answer among several, for a screen reader", () => {
	afterEach(() => jest.restoreAllMocks());
	it("avoids on iOS the role React Native only speaks in English", () => {
		jest.replaceProperty(Platform, "OS", "ios");
		expect(choiceRole(true)).toEqual({
			accessibilityRole: "button", accessibilityState: { selected: true }
		});
	});
	it("stays a radio on Android", () => {
		jest.replaceProperty(Platform, "OS", "android");
		expect(choiceRole(false, { disabled: true })).toEqual({
			accessibilityRole: "radio",
			accessibilityState: {
				checked: false, disabled: true
			}
		});
	});
});
