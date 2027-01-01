import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	expeditionStartBlocker, validateExpeditionPrerequisites
} from "../../../src/core/expeditions/ExpeditionValidation";
import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import { Maps } from "../../../src/core/maps/Maps";
import { PetExpeditions } from "../../../src/core/database/game/models/PetExpedition";
import { PetEntities } from "../../../src/core/database/game/models/PetEntity";
import type { Player } from "../../../src/core/database/game/models/Player";
import type { PetEntity } from "../../../src/core/database/game/models/PetEntity";
import type { Pet } from "../../../src/data/Pet";

vi.mock("../../../src/core/maps/Maps", () => ({ Maps: { isOnContinent: vi.fn() } }));

const { ERROR_CODES, REQUIREMENTS } = ExpeditionConstants;
const PLAYER = {} as Player;
const PET_MODEL = {} as Pet;

function pet(lovePoints: number, feedCooldown: number): PetEntity {
	return {
		lovePoints, getFeedCooldown: () => feedCooldown
	} as unknown as PetEntity;
}

describe("expeditionStartBlocker", () => {
	beforeEach(() => {
		vi.mocked(Maps.isOnContinent).mockReturnValue(true);
	});

	it("lets a loving and fed pet leave from the continent, right at the love it takes", () => {
		expect(expeditionStartBlocker(PLAYER, pet(REQUIREMENTS.MIN_LOVE_POINTS, 1), PET_MODEL)).toBeNull();
	});

	it("tells one reason at a time: the love first, then the hunger, then the place", () => {
		vi.mocked(Maps.isOnContinent).mockReturnValue(false);
		expect(expeditionStartBlocker(PLAYER, pet(REQUIREMENTS.MIN_LOVE_POINTS - 1, 0), PET_MODEL)).toBe(ERROR_CODES.INSUFFICIENT_LOVE);
		expect(expeditionStartBlocker(PLAYER, pet(REQUIREMENTS.MIN_LOVE_POINTS, 0), PET_MODEL)).toBe(ERROR_CODES.PET_HUNGRY);
		expect(expeditionStartBlocker(PLAYER, pet(REQUIREMENTS.MIN_LOVE_POINTS, 1), PET_MODEL)).toBe(ERROR_CODES.NOT_ON_CONTINENT);
	});
});

describe("validateExpeditionPrerequisites", () => {
	const RETURNED_PET = { id: 5 } as PetEntity;

	function expedition(ended: boolean): Awaited<ReturnType<typeof PetExpeditions.getActiveExpeditionForPlayer>> {
		return { hasEnded: () => ended } as never;
	}

	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(PetEntities, "getById").mockResolvedValue(RETURNED_PET);
	});

	it("hands over the expedition and the pet once both are there", async () => {
		const ended = expedition(true);
		vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockResolvedValue(ended);
		await expect(validateExpeditionPrerequisites(3, 5)).resolves.toEqual({
			success: true, activeExpedition: ended, petEntity: RETURNED_PET
		});
		expect(PetExpeditions.getActiveExpeditionForPlayer).toHaveBeenCalledWith(3);
		expect(PetEntities.getById).toHaveBeenCalledWith(5);
	});

	it("refuses without an expedition, before its end, or without the pet", async () => {
		const active = vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockResolvedValue(null);
		await expect(validateExpeditionPrerequisites(3, 5)).resolves.toEqual({
			success: false, errorCode: ERROR_CODES.NO_EXPEDITION
		});
		active.mockResolvedValue(expedition(false));
		await expect(validateExpeditionPrerequisites(3, 5)).resolves.toEqual({
			success: false, errorCode: ERROR_CODES.EXPEDITION_NOT_COMPLETE
		});
		active.mockResolvedValue(expedition(true));
		vi.mocked(PetEntities.getById).mockResolvedValue(null);
		await expect(validateExpeditionPrerequisites(3, 5)).resolves.toEqual({
			success: false, errorCode: ERROR_CODES.NO_PET
		});
	});
});
