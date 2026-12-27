import { claimSunday } from "@/src/display/Leagues";

describe("the day the league reward opens", () => {
	it("names the Sunday, though Core tells the last millisecond of the Saturday", () => {
		const saturdayEnd = new Date(2027, 0, 2, 23, 59, 59, 999).valueOf();
		expect(claimSunday(saturdayEnd)).toContain("03/01/2027");
	});

	it("names the same day on a phone living behind the server", () => {
		// Midnight in Paris is still the Saturday in Lisbon or São Paulo.
		expect(claimSunday(Date.UTC(2027, 0, 2, 22, 59, 59, 999))).toContain("03/01/2027");
	});
});
