import { layoutOf } from "@/src/design/Layout";

describe("layoutOf", () => {
	it.each([
		["a small phone", 360],
		["the widest phone", 440]
	])("keeps %s as it is", (_device, width) => {
		expect(layoutOf(width)).toEqual({
			rail: false, panes: false
		});
	});

	it.each([
		["an iPad mini upright", 744],
		["an Android tablet upright", 800]
	])("puts the tabs of %s on the side, with a single page", (_device, width) => {
		expect(layoutOf(width)).toEqual({
			rail: true, panes: false
		});
	});

	it.each([
		["an iPad mini on its side", 1_133],
		["an Android tablet on its side", 1_280]
	])("shows two pages side by side on %s", (_device, width) => {
		expect(layoutOf(width)).toEqual({
			rail: true, panes: true
		});
	});
});
