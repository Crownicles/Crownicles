import { soundOfDash } from "@/src/audio/RoadSounds";

function road(start: string, end: string, isOnBoat = false): Parameters<typeof soundOfDash>[0] {
	return {
		startMap: {
			id: 1, type: start
		},
		endMap: {
			id: 2, type: end
		},
		isOnBoat
	};
}

describe("sound of a dash", () => {
	it("follows the ground, which changes halfway down the road", () => {
		const leavingTheForest = road("fo", "de");

		expect(soundOfDash(leavingTheForest, 0.3)).toBe("dashGrass");
		expect(soundOfDash(leavingTheForest, 0.8)).toBe("dashSand");
	});

	it("walks on beaten earth where nothing else is known", () => {
		expect(soundOfDash(road("ro", "aMapOfTomorrow"), 1)).toBe("dashEarth");
	});

	it("only pays the token on a boat, where nobody runs", () => {
		expect(soundOfDash(road("be", "iceBeach", true), 1)).toBe("token");
	});
});
