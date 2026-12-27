import {
	describe, expect, it
} from "vitest";
import { getRestProgress } from "../../../src/core/death/Respawn";
import Player from "../../../src/core/database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { getFullRecoveryTime } from "../../../../Lib/src/utils/RespawnUtils";
import { buildPlayer } from "../database/models/PlayerRowFixture";

const DEATH = new Date(Date.UTC(2026, 11, 14, 8));

function deadPlayer(): Player {
	const player = buildPlayer({
		id: 1,
		keycloakId: "dead",
		level: 40,
		effectId: Effect.DEAD.id,
		effectDuration: Effect.DEAD.timeMinutes,
		effectEndDate: new Date(DEATH.valueOf() + Effect.DEAD.timeMinutes * 60_000)
	});
	player.setHealthNoCheck(0);
	return player;
}

describe("rest of a dead player", () => {
	it("tells the health they would come back with, growing with the rest, and when it will be whole", () => {
		const player = deadPlayer();
		const atOnce = getRestProgress(player, DEATH);
		const halfway = getRestProgress(player, new Date(DEATH.valueOf() + getFullRecoveryTime() / 2));
		const rested = getRestProgress(player, new Date(DEATH.valueOf() + getFullRecoveryTime()));
		expect(atOnce?.fullRecoveryAt).toBe(DEATH.valueOf() + getFullRecoveryTime());
		expect(atOnce!.health).toBeGreaterThan(0);
		expect(halfway!.health).toBeGreaterThan(atOnce!.health);
		expect(rested!.health).toBe(player.getMaxHealth());
	});

	it("tells nothing of a player alive", () => {
		expect(getRestProgress(buildPlayer({
			id: 2, keycloakId: "alive", effectId: Effect.NO_EFFECT.id
		}), DEATH)).toBeUndefined();
	});
});
