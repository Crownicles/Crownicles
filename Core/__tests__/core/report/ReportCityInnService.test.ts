import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import type {
	ReactionCollectorInnMealReaction, ReactionCollectorInnRoomReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { cureAffectionUnderLock } from "../../../src/core/alterations/PlayerAlterations";
import type { Player } from "../../../src/core/database/game/models/Player";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import {
	handleInnMealReaction, handleInnRoomReaction
} from "../../../src/core/report/ReportCityInnService";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import { catchUpSleepOrRefuseBedUnderLock } from "../../../src/core/report/ReportCatchUpSleepService";
import { crowniclesInstance } from "../../../src/app";

vi.mock("../../../src/app", () => ({
	crowniclesInstance: {
		logsDatabase: {
			logInnMeal: vi.fn().mockResolvedValue(undefined),
			logInnRoom: vi.fn().mockResolvedValue(undefined)
		}
	}
}));

vi.mock("../../../src/core/database/game/models/InventorySlot", () => ({
	InventorySlots: {
		getPlayerActiveObjects: vi.fn()
	}
}));

vi.mock("../../../src/core/missions/MissionsController", () => ({
	MissionsController: {
		update: vi.fn().mockResolvedValue(undefined)
	}
}));

vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));

vi.mock("../../../src/core/alterations/PlayerAlterations", () => ({
	cureAffectionUnderLock: vi.fn().mockResolvedValue(false)
}));

vi.mock("../../../src/core/report/ReportCatchUpSleepService", () => ({
	catchUpSleepOrRefuseBedUnderLock: vi.fn().mockResolvedValue(false)
}));

describe("handleInnMealReaction", () => {
	const activeObjects = {};
	const player = {
		id: 1,
		keycloakId: "inn-meal-player",
		money: 1000,
		fightPointsLost: 10,
		lastMealAt: null as Date | null,
		canEat: vi.fn().mockReturnValue(true),
		nextMealAvailableAt: vi.fn(),
		getCumulativeEnergy: vi.fn().mockReturnValue(5),
		spendMoney: vi.fn(),
		addEnergy: vi.fn(),
		eatMeal: vi.fn(),
		save: vi.fn().mockResolvedValue(undefined),
		getCurrentCityId: vi.fn().mockReturnValue(null)
	};
	const reaction = {
		innId: "inn",
		meal: {
			mealId: "meal",
			price: 100,
			energy: 4
		}
	} as ReactionCollectorInnMealReaction;

	beforeEach(() => {
		vi.clearAllMocks();
		player.money = 1000;
		player.fightPointsLost = 10;
		player.lastMealAt = null;
		player.canEat.mockReturnValue(true);
		player.spendMoney.mockImplementation(async () => {
			player.fightPointsLost = 10;
			player.lastMealAt = null;
		});
		player.addEnergy.mockImplementation(() => {
			player.fightPointsLost = 6;
		});
		player.eatMeal.mockImplementation(() => {
			player.lastMealAt = new Date();
		});
		vi.mocked(InventorySlots.getPlayerActiveObjects).mockResolvedValue(activeObjects as never);
		vi.mocked(withLockedPlayerAndMissions).mockImplementation(async (_playerId, callback) => await callback(player as Player));
	});

	it("applies energy and cooldown after spendMoney reloads the player", async () => {
		await handleInnMealReaction(player as Player, reaction, []);

		expect(player.spendMoney).toHaveBeenCalledWith({
			response: expect.any(Array),
			amount: reaction.meal.price,
			reason: NumberChangeReason.INN_MEAL
		});
		expect(player.fightPointsLost).toBe(6);
		expect(player.lastMealAt).toBeInstanceOf(Date);
		expect(player.spendMoney.mock.invocationCallOrder[0])
			.toBeLessThan(player.addEnergy.mock.invocationCallOrder[0]);
		expect(player.addEnergy.mock.invocationCallOrder[0])
			.toBeLessThan(player.save.mock.invocationCallOrder[0]);
		expect(MissionsController.update).toHaveBeenCalledWith(player, expect.any(Array), { missionId: "innMeal" });
	});

	it("cures the affections a meal cures, after the meal", async () => {
		const response: CrowniclesPacket[] = [];

		await handleInnMealReaction(player as Player, reaction, response);

		expect(cureAffectionUnderLock).toHaveBeenCalledWith(player, ALTERATION_REMEDIES.MEAL, {
			response, notify: true
		});
		expect(player.save.mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(cureAffectionUnderLock).mock.invocationCallOrder[0]);
	});

	it("announces and logs only the energy recovered at the cap", async () => {
		player.getCurrentCityId.mockReturnValueOnce("boug_coton");
		player.getCumulativeEnergy.mockReturnValueOnce(99).mockReturnValueOnce(100);
		const response: CrowniclesPacket[] = [];
		await handleInnMealReaction(player as Player, reaction, response);
		expect(response).toMatchObject([{ energy: 1 }]);
		expect(crowniclesInstance?.logsDatabase.logInnMeal).toHaveBeenCalledWith(expect.objectContaining({
			energyBefore: 99, energyGained: 1
		}));
	});

	it("cures nothing when the player cannot eat", async () => {
		player.canEat.mockReturnValue(false);

		await handleInnMealReaction(player as Player, reaction, []);

		expect(cureAffectionUnderLock).not.toHaveBeenCalled();
	});
});

describe("handleInnRoomReaction", () => {
	const player = {
		id: 2,
		keycloakId: "inn-room-player",
		money: 1000,
		lastBedUsedAt: null as Date | null,
		getHealth: vi.fn().mockReturnValue(10),
		addHealth: vi.fn().mockResolvedValue({ applied: 20 }),
		spendMoney: vi.fn().mockResolvedValue(undefined),
		save: vi.fn().mockResolvedValue(undefined),
		getCurrentCityId: vi.fn().mockReturnValue(null)
	};
	const reaction = {
		innId: "inn",
		room: {
			roomId: "room",
			price: 100,
			health: 20
		}
	} as ReactionCollectorInnRoomReaction;

	beforeEach(() => {
		vi.clearAllMocks();
		player.lastBedUsedAt = null;
		vi.mocked(withLockedPlayerAndMissions).mockImplementation(async (_playerId, callback) => await callback(player as unknown as Player));
	});

	it("cures the affections a bed cures before the health of the night", async () => {
		player.getCurrentCityId.mockReturnValueOnce("boug_coton");
		player.getHealth.mockReturnValueOnce(99);
		player.addHealth.mockResolvedValueOnce({ applied: 1 });
		const response: CrowniclesPacket[] = [];

		await handleInnRoomReaction(player as unknown as Player, reaction, response);

		expect(cureAffectionUnderLock).toHaveBeenCalledWith(player, ALTERATION_REMEDIES.BED, {
			response, notify: true
		});
		expect(vi.mocked(cureAffectionUnderLock).mock.invocationCallOrder[0])
			.toBeLessThan(player.addHealth.mock.invocationCallOrder[0]);
		expect(response).toMatchObject([{ health: 1 }]);
		expect(crowniclesInstance?.logsDatabase.logInnRoom).toHaveBeenCalledWith(expect.objectContaining({
			healthBefore: 99, healthGained: 1
		}));
	});

	it("cures nothing while the beds are on cooldown, and leaves the room to the sleep a tired player catches up", async () => {
		player.lastBedUsedAt = new Date();
		const response: CrowniclesPacket[] = [];

		await handleInnRoomReaction(player as unknown as Player, reaction, response);

		expect(cureAffectionUnderLock).not.toHaveBeenCalled();
		expect(player.addHealth).not.toHaveBeenCalled();
		expect(catchUpSleepOrRefuseBedUnderLock).toHaveBeenCalledWith(player, {
			response,
			nextBedAvailableAt: player.lastBedUsedAt.valueOf() + HomeConstants.BED_COOLDOWN_MS,
			reason: NumberChangeReason.INN_ROOM,
			price: reaction.room.price
		});
		expect(MissionsController.update).not.toHaveBeenCalled();
	});

	it("counts the sleep a tired player caught up as a night at the inn, not as a heal in a bed", async () => {
		player.lastBedUsedAt = new Date();
		vi.mocked(catchUpSleepOrRefuseBedUnderLock).mockResolvedValueOnce(true);

		await handleInnRoomReaction(player as unknown as Player, reaction, []);

		expect(vi.mocked(MissionsController.update).mock.calls.map(call => call[2].missionId)).toEqual(["sleepInInn"]);
		expect(player.save).not.toHaveBeenCalled();
	});
});
