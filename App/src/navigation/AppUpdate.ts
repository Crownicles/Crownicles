import {
	Linking, Platform
} from "react-native";
import { AppConstants } from "@/src/AppConstants";

/** Opens the store page of the app. When no address opens, the notice that asks for the update stays as it is. */
export async function openAppUpdate(): Promise<void> {
	const urls = Platform.OS === "ios" ? AppConstants.UPDATE_URLS.IOS : AppConstants.UPDATE_URLS.ANDROID;
	for (const url of urls) {
		try {
			await Linking.openURL(url);
			return;
		}
		catch (error) {
			console.warn("Update page not opened:", url, error);
		}
	}
}
