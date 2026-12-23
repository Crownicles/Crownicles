import {
	afterEach, describe, it, expect, vi
} from "vitest";
import {
	getFoodIndexOf, giveFoodToGuild, storeFoodInGuild
} from "../../../src/core/utils/FoodUtils";
import {
	Guild, Guilds
} from "../../../src/core/database/game/models/Guild";
import Player from "../../../src/core/database/game/models/Player";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { PetFood } from "../../../../Lib/src/types/PetFood";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { GiveFoodToGuildPacket } from "../../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { NoFoodSpaceInGuildPacket } from "../../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";

const CAPACITY = 90;

function guildWithMeat(stored: number): Guild & { stored: number } {
	const guild = {
		stored,
		isStorageFullFor: (_food: string, quantity: number): boolean => guild.stored + quantity > CAPACITY,
		addFood: (_food: string, quantity: number): void => {
			guild.stored += quantity;
		},
		save: vi.fn().mockResolvedValue(undefined)
	};
	return guild as unknown as Guild & { stored: number }; // Only the storage of the guild is read
}

const TWO_MEATS = {
	food: PetFood.MEAT, quantity: 2, reason: NumberChangeReason.BIG_EVENT
};

describe('FoodUtils', () => {
	describe('getFoodIndexOf', () => {
		it('should correctly index the type of food', () => {
			expect(getFoodIndexOf("commonFood")).toBe(0);
			expect(getFoodIndexOf("herbivorousFood")).toBe(1);
			expect(getFoodIndexOf("carnivorousFood")).toBe(2);
			expect(getFoodIndexOf("ultimateFood")).toBe(3);
		});
	});

	describe("storeFoodInGuild", () => {
		it("fills the storage up to its last place and announces the food", async () => {
			const guild = guildWithMeat(CAPACITY - 2);
			const response: CrowniclesPacket[] = [];

			await storeFoodInGuild(response, guild, TWO_MEATS);

			expect(guild.stored).toBe(CAPACITY);
			expect(guild.save).toHaveBeenCalledOnce();
			expect(response).toHaveLength(1);
			expect(response[0]).toBeInstanceOf(GiveFoodToGuildPacket);
			expect(response[0]).toMatchObject({
				quantity: 2, selectedFoodIndex: 2
			});
		});

		it("throws all the food away when it does not fit", async () => {
			const guild = guildWithMeat(CAPACITY - 1);
			const response: CrowniclesPacket[] = [];

			await storeFoodInGuild(response, guild, TWO_MEATS);

			expect(guild.stored).toBe(CAPACITY - 1);
			expect(guild.save).not.toHaveBeenCalled();
			expect(response).toHaveLength(1);
			expect(response[0]).toBeInstanceOf(NoFoodSpaceInGuildPacket);
			expect(response[0]).toMatchObject({
				food: PetFood.MEAT, quantity: 2
			});
		});
	});

	describe("giveFoodToGuild", () => {
		afterEach(() => {
			vi.restoreAllMocks();
		});

		it("stores the food in the guild of the player", async () => {
			const guild = guildWithMeat(0);
			vi.spyOn(Guilds, "getById").mockResolvedValue(guild);
			const response: CrowniclesPacket[] = [];

			await giveFoodToGuild(response, { guildId: 4 } as Player, PetFood.MEAT, 3, NumberChangeReason.SMALL_EVENT);

			expect(Guilds.getById).toHaveBeenCalledWith(4);
			expect(guild.stored).toBe(3);
			expect(response[0]).toBeInstanceOf(GiveFoodToGuildPacket);
		});

		it("says the food is lost when the guild no longer exists", async () => {
			vi.spyOn(Guilds, "getById").mockResolvedValue(null);
			const response: CrowniclesPacket[] = [];

			await giveFoodToGuild(response, { guildId: 4 } as Player, PetFood.MEAT, 3, NumberChangeReason.SMALL_EVENT);

			expect(response[0]).toBeInstanceOf(NoFoodSpaceInGuildPacket);
		});
	});
});
