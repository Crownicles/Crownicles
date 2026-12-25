import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	getEffectiveCooldownRemainingTimeMs, getMissingMoneyToFreePet, hasShelterAccess
} from "../../../src/core/utils/PetFreeUtils";
import { PetEntity } from "../../../src/core/database/game/models/PetEntity";
import { PetFreeConstants } from "../../../../Lib/src/constants/PetFreeConstants";
import { GuildConstants } from "../../../../Lib/src/constants/GuildConstants";
import { buildPlayer } from "../database/models/PlayerRowFixture";
import {
	CHIEF_ID, GUILD_ID, makeGuild
} from "../commands/guild/GuildFixture";

const NOW = new Date("2026-12-25T12:00:00Z");
const MEMBER_ID = 7;

describe("freeing a pet", () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("takes pets out of the shelter of one's own guild, once trusted", () => {
		const guild = makeGuild();
		const trusted = { guildJoinedAt: new Date(NOW.getTime() - GuildConstants.PROBATION_DURATION_MS) };
		const member = {
			id: MEMBER_ID, guildId: GUILD_ID
		};
		expect(hasShelterAccess(buildPlayer({
			...member, ...trusted
		}), guild)).toBe(true);
		expect(hasShelterAccess(buildPlayer({
			...member, guildJoinedAt: NOW
		}), guild)).toBe(false);
		expect(hasShelterAccess(buildPlayer({
			...member, ...trusted, guildId: GUILD_ID + 1
		}), guild)).toBe(false);
	});

	it("makes a player without guild wait, but not a chief", () => {
		const freedNow = { lastPetFree: NOW };
		expect(getEffectiveCooldownRemainingTimeMs(buildPlayer(freedNow), null)).toBe(PetFreeConstants.FREE_COOLDOWN);
		expect(getEffectiveCooldownRemainingTimeMs(buildPlayer({
			...freedNow, id: CHIEF_ID, guildId: GUILD_ID
		}), makeGuild())).toBe(0);
	});

	it("cannot be paid with money frozen by a debt", () => {
		const player = buildPlayer({ money: PetFreeConstants.FREE_FEISTY_COST });
		const feisty = { isFeisty: () => true } as PetEntity;
		expect(getMissingMoneyToFreePet(player, feisty)).toBe(0);
		vi.spyOn(player, "isMoneyFrozen").mockReturnValue(true);
		expect(getMissingMoneyToFreePet(player, feisty)).toBe(PetFreeConstants.FREE_FEISTY_COST);
	});
});
