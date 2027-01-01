import { oneTimeMemory } from "@/src/store/OneTimeMemory";

describe("what a page said before an action", () => {
	it("is given back once, so another action does not inherit it", () => {
		const memory = oneTimeMemory<string>();
		expect(memory.take()).toBeUndefined();
		memory.remember("stove");
		expect(memory.take()).toBe("stove");
		expect(memory.take()).toBeUndefined();
	});

	it("only keeps the last promise", () => {
		const memory = oneTimeMemory<string>();
		memory.remember("stove");
		memory.remember(undefined);
		expect(memory.take()).toBeUndefined();
	});
});
