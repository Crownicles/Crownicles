import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import { processDueAlterationNotifications } from "../../../src/core/alterations/AlterationNotifications";
import Player from "../../../src/core/database/game/models/Player";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { buildPlayer } from "../database/models/PlayerRowFixture";

const NOW = new Date("2026-12-19T10:00:00Z");
const BEFORE = new Date("2026-12-19T09:00:00Z");
const AFTER = new Date("2026-12-19T11:00:00Z");

describe("natural alteration reminders", () => {
	beforeEach(() => {
		vi.spyOn(Player, "update").mockResolvedValue([1]);
		vi.spyOn(PacketUtils, "sendNotifications").mockImplementation(() => undefined);
	});

	afterEach(() => vi.restoreAllMocks());

	it("groups simultaneous ends but leaves an affection waiting for its event alone", async () => {
		const timers = {
			effectId: Effect.WORKING.id,
			effectEndDate: BEFORE,
			activityEndPending: true,
			affectionId: Effect.SICK.id,
			affectionEndDate: NOW,
			affectionEndPending: true,
			affectionLastsUntilTrigger: false
		};
		vi.spyOn(Player, "findAll").mockResolvedValue([
			buildPlayer({ ...timers, id: 1, keycloakId: "both" }),
			buildPlayer({ ...timers, id: 2, keycloakId: "activity", affectionLastsUntilTrigger: true }),
			buildPlayer({ ...timers, id: 3, keycloakId: "affection", effectEndDate: AFTER })
		]);

		await processDueAlterationNotifications(NOW);

		expect(PacketUtils.sendNotifications).toHaveBeenCalledWith([
			{ keycloakId: "both", alterationIds: ["working", "sick"] },
			{ keycloakId: "activity", alterationIds: ["working"] },
			{ keycloakId: "affection", alterationIds: ["sick"] }
		]);
		expect(vi.mocked(Player.update).mock.calls[1][0]).toEqual({ activityEndPending: false });
		expect(vi.mocked(Player.update).mock.calls[2][0]).toEqual({ affectionEndPending: false });
	});

	it("does not dispatch an unclaimed timer or one still waiting for a destination", async () => {
		const lost = {
			affectionId: Effect.LOST.id, affectionEndPending: true, affectionEndDate: BEFORE
		};
		vi.spyOn(Player, "findAll").mockResolvedValue([
			buildPlayer({ ...lost, affectionLastsUntilTrigger: true }),
			buildPlayer({ ...lost, affectionLastsUntilTrigger: false })
		]);
		vi.mocked(Player.update).mockResolvedValue([0]);
		await processDueAlterationNotifications(NOW);
		expect(Player.update).toHaveBeenCalledOnce();
		expect(PacketUtils.sendNotifications).not.toHaveBeenCalled();
	});

	it("delivers earlier claims even if a later write fails", async () => {
		vi.spyOn(Player, "findAll").mockResolvedValue([1, 2].map(id => buildPlayer({
			id, keycloakId: `player-${id}`, effectId: Effect.SLEEPING.id, activityEndPending: true, effectEndDate: BEFORE
		})));
		vi.mocked(Player.update).mockResolvedValueOnce([1]).mockRejectedValueOnce(new Error("write failed"));
		await expect(processDueAlterationNotifications(NOW)).rejects.toThrow("write failed");
		expect(PacketUtils.sendNotifications).toHaveBeenCalledWith([{ keycloakId: "player-1", alterationIds: ["sleeping"] }]);
	});
});
