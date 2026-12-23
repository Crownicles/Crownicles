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
const { CANDIDATES } = FightConstants.KING_GUARD.RATING;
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

	it("draws one of the guards as strong as the player once the matchup of the classes is counted", async () => {
		// The guards of even matchup are the ones whose rating equals the one of the player plus its advantage
		const expected = guards.filter(guard => guard.level === 200);
		vi.mocked(KingGuardStates.getGlories).mockResolvedValue(new Map(guards.map(guard => [
			guard.id,
			guard.level === 200 ? RATING + getKingGuardClassMatchup(PLAYER_CLASS, guard.classId) : RATING + 1_000
		])));

		expect(expected).toHaveLength(CANDIDATES);
		expect(await pickManyIds()).toEqual(new Set(expected.map(guard => guard.id)));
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
