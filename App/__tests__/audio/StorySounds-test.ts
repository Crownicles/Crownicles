import { soundOfStory } from "@/src/audio/StorySounds";

describe("sound of a story", () => {
	it("turns a page when nothing else is to be heard", () => {
		expect(soundOfStory([])).toBe("page");
		expect(soundOfStory([
			{
				tone: "gain", unit: "xp"
			}
		])).toBe("page");
	});

	it("tells a wound before the coins which came with it", () => {
		const coins = {
			tone: "gain", unit: "money"
		} as const;

		expect(soundOfStory([coins])).toBe("purse");
		expect(soundOfStory([
			coins,
			{
				tone: "loss", unit: "lostHealth"
			}
		])).toBe("wound");
	});

	it("tells spent money apart from won money", () => {
		expect(soundOfStory([
			{
				tone: "loss", unit: "lostMoney"
			}
		])).toBe("counter");
	});
});
