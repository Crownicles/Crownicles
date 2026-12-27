export abstract class AppConstants {
	static readonly PACKET_TIMEOUT = 20000; // 20 seconds

	static readonly LEGAL_URLS = {
		PRIVACY: "https://crownicles.com/confidentialite/",
		TERMS: "https://crownicles.com/conditionsutilisation/"
	} as const;

	// Where the app is updated, tried in order: iOS only ships through TestFlight until it is on the App Store
	static readonly UPDATE_URLS = {
		IOS: ["itms-beta://beta.itunes.apple.com/v1/app/6817506959", "https://apps.apple.com/app/id6817506959"],
		ANDROID: ["https://play.google.com/store/apps/details?id=com.crownicles.app"]
	} as const;

	// Signs the images players share outside the app
	static readonly BRAND_NAME = "Crownicles";

	static readonly WEBSITE_HOST = "crownicles.com";

	// How long a cached entity is served without asking the server again, when no action invalidated it
	static readonly GAME_STATE_STALE_TIME = 30000; // 30 seconds

	// How often a screen asks again while the whole game is paused, so that it comes back by itself
	static readonly GAME_PAUSE_RETRY_TIME = 15000; // 15 seconds

	// Quantities the guild food shop offers at a tap, as Discord does; the amount filling the storage is added to them
	static readonly GUILD_FOOD_QUICK_AMOUNTS = [
		1,
		10,
		100
	] as const;
}
