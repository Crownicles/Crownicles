import {
	Linking, Platform
} from "react-native";
import { AppConstants } from "@/src/AppConstants";
import { openAppUpdate } from "@/src/navigation/AppUpdate";

const {
	IOS, ANDROID
} = AppConstants.UPDATE_URLS;

describe("openAppUpdate", () => {
	const openURL = jest.spyOn(Linking, "openURL");
	const warn = jest.spyOn(console, "warn");

	beforeEach(() => {
		openURL.mockReset().mockResolvedValue(undefined);
		warn.mockReset().mockImplementation(() => undefined);
	});

	afterAll(() => jest.restoreAllMocks());

	it("opens the Play Store on Android", async () => {
		jest.replaceProperty(Platform, "OS", "android");
		await openAppUpdate();
		expect(openURL.mock.calls).toEqual([[ANDROID[0]]]);
	});

	it("opens TestFlight on iOS, and nothing else once it did", async () => {
		jest.replaceProperty(Platform, "OS", "ios");
		await openAppUpdate();
		expect(openURL.mock.calls).toEqual([[IOS[0]]]);
	});

	it("falls back on the App Store when TestFlight is not installed", async () => {
		jest.replaceProperty(Platform, "OS", "ios");
		openURL.mockRejectedValueOnce(new Error("no app for this address"));
		await openAppUpdate();
		expect(openURL.mock.calls).toEqual([[IOS[0]], [IOS[1]]]);
	});

	it.each(["ios", "android"] as const)("gives up quietly when no address opens on %s", async os => {
		jest.replaceProperty(Platform, "OS", os);
		openURL.mockRejectedValue(new Error("no app for this address"));
		await expect(openAppUpdate()).resolves.toBeUndefined();
		expect(openURL).toHaveBeenCalledTimes(os === "ios" ? 2 : 1);
	});
});
