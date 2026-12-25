import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/database/game/models/KingGuardState", () => ({
	KingGuardStates: { getGlories: vi.fn() }
}));
vi.mock("../../../../src/core/database/logs/requests/LogsKingGuardFightsRequests", () => ({
	LogsKingGuardFightsRequests: { getLastGuardIds: vi.fn() }
}));

import type Player from "../../../../src/core/database/game/models/Player";
import { KingGuardStates } from "../../../../src/core/database/game/models/KingGuardState";
import { LogsKingGuardFightsRequests } from "../../../../src/core/database/logs/requests/LogsKingGuardFightsRequests";
import { pickKingGuard } from "../../../../src/core/fights/kingGuards/KingGuardMatchmaking";
import { KingGuardDataController } from "../../../../src/data/KingGuard";
import { getKingGuardClassMatchup } from "../../../../src/data/KingGuardClassMatchups";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";

const PLAYER_CLASS = 22;
const RATING = 2_000;
const {
	CANDIDATES, PLAYER_ADVANTAGE
} = FightConstants.KING_GUARD.RATING;
const TARGET_STRENGTH = RATING - PLAYER_ADVANTAGE;
const guards = KingGuardDataController.instance.getAll();
const player = {
	keycloakId: "player", class: PLAYER_CLASS, getGuardGloryPoints: () => RATING
} as unknown as Player;

async function pickManyIds(): Promise<Set<number>> {
	const picked = await Promise.all(Array.from({ length: 300 }, () => pickKingGuard(player)));
	return new Set(picked.map(guard => guard.id));
}

describe("pickKingGuard", () => {
	beforeEach(() => {
		vi.mocked(LogsKingGuardFightsRequests.getLastGuardIds).mockResolvedValue([]);
	});

	it("draws one of the guards slightly weaker than the player once the matchup of the classes is counted", async () => {
		// Once their matchup is counted, the guards of level 200 have the target strength, the other ones being stronger or weaker
		const expected = guards.filter(guard => guard.level === 200);
		const strengthOf = (level: number): number => {
			if (level === 200) {
				return TARGET_STRENGTH;
			}
			return level > 200 ? RATING : TARGET_STRENGTH - PLAYER_ADVANTAGE;
		};
		vi.mocked(KingGuardStates.getGlories).mockResolvedValue(new Map(guards.map(guard => [
			guard.id,
			strengthOf(guard.level) + getKingGuardClassMatchup(PLAYER_CLASS, guard.classId)
		])));

		expect(expected).toHaveLength(CANDIDATES);
		expect(await pickManyIds()).toEqual(new Set(expected.map(guard => guard.id)));
	});

	it("keeps the first guards of the library when more guards than needed are as strong as each other", async () => {
		const samePlayerClass = guards.filter(guard => guard.classId === PLAYER_CLASS);
		vi.mocked(KingGuardStates.getGlories).mockResolvedValue(new Map([...samePlayerClass].reverse().map(guard => [guard.id, RATING])));

		expect(await pickManyIds()).toEqual(new Set(samePlayerClass.slice(0, CANDIDATES).map(guard => guard.id)));
	});

	it("leaves out the last guards the player fought and the guards without rating", async () => {
		const [recent, unrated, ...others] = guards.slice(0, CANDIDATES + 2);
		vi.mocked(LogsKingGuardFightsRequests.getLastGuardIds).mockResolvedValue([recent.id]);
		vi.mocked(KingGuardStates.getGlories).mockResolvedValue(new Map([recent, ...others].map(guard => [guard.id, RATING])));

		const picked = await pickManyIds();

		expect(picked).toEqual(new Set(others.map(guard => guard.id)));
		expect(picked.has(unrated.id)).toBe(false);
	});
});
