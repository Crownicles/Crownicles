import type { FightSide } from "@/src/display/FightMotion";

type StagePoint = {
	x: number; y: number;
};

/** Where the fighters stand: the centre of each portrait, from which attacks leave and on which they land, and the card around it. */
export type FightStageLayout = {
	points: Record<FightSide, StagePoint>;
	cards: Record<FightSide, {
		top: number; height: number;
	}>;
};

export const FIGHTER_CARD_PADDING = 12;
export const PORTRAIT_SIZE = 52;
const PORTRAIT_CENTER = FIGHTER_CARD_PADDING + PORTRAIT_SIZE / 2;

/** The opponent stands at the top with their portrait on the right, the player at the bottom with theirs on the left: they face each other across the screen. */
export function fightStageLayout(stage: {
	width: number; height: number;
}, cardHeights: Record<FightSide, number>): FightStageLayout {
	const selfTop = stage.height - cardHeights.self;
	return {
		points: {
			self: {
				x: PORTRAIT_CENTER, y: selfTop + PORTRAIT_CENTER
			},
			opponent: {
				x: stage.width - PORTRAIT_CENTER, y: PORTRAIT_CENTER
			}
		},
		cards: {
			self: {
				top: selfTop, height: cardHeights.self
			},
			opponent: {
				top: 0, height: cardHeights.opponent
			}
		}
	};
}

/** The line from one fighter to the other: how long it is, and how far it leans from the horizontal. */
export function fighterSpan({
	self, opponent
}: FightStageLayout["points"]): {
	length: number; angle: number;
} {
	const across = opponent.x - self.x;
	const down = opponent.y - self.y;
	return {
		length: Math.hypot(across, down), angle: Math.atan2(down, across) * 180 / Math.PI
	};
}
