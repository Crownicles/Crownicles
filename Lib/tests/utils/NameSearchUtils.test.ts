import {
	describe, expect, it
} from "vitest";
import {
	getEditDistance, normalizeName, searchByName
} from "../../src/utils/NameSearchUtils";

describe("normalizeName", () => {
	it("keeps only the letters and the digits, without case nor accent", () => {
		expect(normalizeName("[B1] Bànane_Plantain 🪖")).toBe("b1bananeplantain");
	});
});

describe("getEditDistance", () => {
	it.each([
		["banane", "banane", 0],
		["bananeplantin", "bananeplantain", 1],
		["chat", "chien", 3],
		["", "abc", 3],
		["abc", "", 3]
	])("between %s and %s is %i", (first, second, distance) => {
		expect(getEditDistance(first, second)).toBe(distance);
	});
});

describe("searchByName", () => {
	const names = ["BananePlantain", "Drapht", "Banane", "drapht"];
	const search = (name: string): ReturnType<typeof searchByName<string>> => searchByName(name, names, candidate => candidate);

	it("forgives a misspelled name", () => {
		expect(search("bananeplantin").matches).toEqual(["BananePlantain"]);
	});

	it("prefers the exact name to a close one", () => {
		expect(search("banane").matches).toEqual(["Banane"]);
	});

	it("gives every candidate with the same name", () => {
		expect(search("DRAPHT").matches).toEqual(["Drapht", "drapht"]);
	});

	it("matches nobody but suggests the closest names when they are too different", () => {
		const { matches, closest } = search("bananier");
		expect(matches).toEqual([]);
		expect(closest[0]).toBe("Banane");
	});

	it("handles an empty list", () => {
		expect(searchByName("banane", [], String)).toEqual({
			matches: [], closest: []
		});
	});
});
