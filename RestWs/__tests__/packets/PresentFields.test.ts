import {describe, expect, it} from "vitest";
import {presentFields} from "../../src/packets/fromServer/PresentFields";

describe("presentFields", () => {
	it("copies the listed fields that hold something, zero and false included", () => {
		expect(presentFields({debt: 0, isOnBoat: false, effect: "", other: 1}, ["debt", "isOnBoat", "effect"])).toEqual({debt: 0, isOnBoat: false, effect: ""});
	});
	it("leaves an absent field out instead of setting it to undefined", () => {
		const source: {debt?: number; wakeUp?: object | null} = {debt: undefined, wakeUp: null};
		expect(Object.keys(presentFields(source, ["debt", "wakeUp"]))).toEqual([]);
	});
});
