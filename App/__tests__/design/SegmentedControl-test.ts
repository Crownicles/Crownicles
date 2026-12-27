import { splitName } from "@/src/design/SegmentedControl";

describe("the name of a segment in large text", () => {
	it("is split between its words, near the middle", () => {
		expect(splitName("Normale (1×)")).toEqual(["Normale", "(1×)"]);
		expect(splitName("Défi du roi")).toEqual(["Défi", "du roi"]);
	});
	it("stays whole when it is a single word", () => {
		expect(splitName("Missions")).toEqual(["Missions"]);
	});
});
