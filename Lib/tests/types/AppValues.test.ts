import {
	describe, expect, it
} from "vitest";
import {
	APP_STATE_FLAGS, isAppStateFlag
} from "../../src/types/AppState";
import {
	ALL_NOTIFICATION_TYPES, DEFAULT_NOTIFICATION_PREFERENCES, isNotificationType
} from "../../src/types/NotificationPreferences";
import {
	isPushPlatform, isPushToken, PUSH_TOKEN_MAX_LENGTH
} from "../../src/types/PushDevices";

/** `appSeen` is an INT UNSIGNED: one more flag than its bits would be lost without a word. */
const APP_SEEN_BITS = 32;

describe("values the app sends", () => {
	it("keeps every flag of the app within its column", () => {
		expect(APP_STATE_FLAGS.length).toBeLessThanOrEqual(APP_SEEN_BITS);
		expect(new Set(APP_STATE_FLAGS).size).toBe(APP_STATE_FLAGS.length);
	});

	it("only takes the flags, platforms and notifications it knows", () => {
		expect(APP_STATE_FLAGS.every(isAppStateFlag)).toBe(true);
		expect(isAppStateFlag("unknown")).toBe(false);
		expect(isPushPlatform("ios")).toBe(true);
		expect(isPushPlatform("windows")).toBe(false);
		expect(ALL_NOTIFICATION_TYPES.every(isNotificationType)).toBe(true);
		expect(isNotificationType(3)).toBe(false);
	});

	it("wants every notification by default", () => {
		expect(Object.keys(DEFAULT_NOTIFICATION_PREFERENCES)).toEqual([...ALL_NOTIFICATION_TYPES]);
		expect(Object.values(DEFAULT_NOTIFICATION_PREFERENCES).every(Boolean)).toBe(true);
	});

	it("refuses a push token that is empty, too long or carries anything but token characters", () => {
		expect(isPushToken("abc:DEF_1-2.3")).toBe(true);
		expect(isPushToken("")).toBe(false);
		expect(isPushToken("a".repeat(PUSH_TOKEN_MAX_LENGTH + 1))).toBe(false);
		expect(isPushToken("a/b c")).toBe(false);
	});
});
