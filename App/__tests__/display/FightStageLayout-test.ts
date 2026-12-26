import {
	fighterSpan, fightStageLayout
} from "@/src/display/FightStageLayout";

describe("the fight stage", () => {
	const layout = fightStageLayout({
		width: 366, height: 500
	}, {
		self: 120, opponent: 110
	});

	it("faces the fighters across the screen, each inside their own card", () => {
		const {
			points, cards
		} = layout;
		expect(points.self.x).toBeGreaterThan(points.opponent.x);
		expect(points.self.y).toBeGreaterThan(points.opponent.y);
		expect(cards.self.top + cards.self.height).toBe(500);
		for (const side of ["self", "opponent"] as const) {
			expect(points[side].y).toBeGreaterThan(cards[side].top);
			expect(points[side].y).toBeLessThan(cards[side].top + cards[side].height);
		}
	});

	it("leans what joins them along the line between their portraits", () => {
		expect(fighterSpan({
			self: {
				x: 0, y: 30
			},
			opponent: {
				x: 40, y: 0
			}
		})).toEqual({
			length: 50, angle: expect.closeTo(-36.87, 2)
		});
	});
});
