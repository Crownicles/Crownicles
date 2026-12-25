import {
	rememberPromisedHome, takePromisedHome
} from "@/src/store/PromisedHome";

describe("home promised with an apartment", () => {
	it("is given back once, so another purchase does not inherit it", () => {
		const home = {
			mapLocationId: 4, level: 3, hasCooking: true
		};
		rememberPromisedHome(home);
		expect(takePromisedHome()).toBe(home);
		expect(takePromisedHome()).toBeUndefined();
	});
});
