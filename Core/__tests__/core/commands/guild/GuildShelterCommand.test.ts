import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] }, WHERE: { EVERYWHERE: [] }
	}
}));

import GuildShelterCommand from "../../../../src/commands/guild/GuildShelterCommand";
import { Guilds } from "../../../../src/core/database/game/models/Guild";
import {
	GuildPet, GuildPets
} from "../../../../src/core/database/game/models/GuildPet";
import {
	PetEntities, PetEntity
} from "../../../../src/core/database/game/models/PetEntity";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandGuildShelterNoPetErrorPacket, CommandGuildShelterPacketRes
} from "../../../../../Lib/src/packets/commands/CommandGuildShelterPacket";
import { PetFreeConstants } from "../../../../../Lib/src/constants/PetFreeConstants";
import { GuildConstants } from "../../../../../Lib/src/constants/GuildConstants";
import {
	buildPlayer, PlayerValues
} from "../../database/models/PlayerRowFixture";
import {
	ELDER_ID, GUILD_ID, makeGuild
} from "./GuildFixture";

const MEMBER_ID = 7;
const NOW = new Date("2026-12-25T12:00:00Z");
const LONG_AGO = new Date(0);

function boarder(id: number, feisty: boolean): PetEntity {
	return {
		id, isFeisty: () => feisty, asOwnedPet: () => ({ typeId: id })
	} as unknown as PetEntity; // Only what the shelter shows, the model needs a database
}

async function shelterOf(values: PlayerValues): Promise<CommandGuildShelterPacketRes["releaseTerms"]> {
	const response: CrowniclesPacket[] = [];
	await new GuildShelterCommand().execute(response, buildPlayer({
		id: MEMBER_ID, guildId: GUILD_ID, guildJoinedAt: LONG_AGO, lastPetFree: LONG_AGO, money: 10_000, ...values
	}));
	expect(response).toEqual([expect.any(CommandGuildShelterPacketRes)]);
	const shelter = response[0] as CommandGuildShelterPacketRes;
	expect(shelter.pets).toEqual([{ typeId: 1 }, { typeId: 2 }]);
	return shelter.releaseTerms;
}

describe("what freeing the pets of the shelter takes", () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
		vi.spyOn(Guilds, "getById").mockResolvedValue(makeGuild());
		vi.spyOn(GuildPets, "getOfGuild").mockResolvedValue([{ petEntityId: 1 }, { petEntityId: 2 }] as GuildPet[]);
		vi.spyOn(PetEntities, "getById").mockImplementation(id => Promise.resolve(boarder(id!, id === 2)));
		return (): void => {
			vi.useRealTimers();
		};
	});

	it("is only money for a feisty pet, to a member who waits for nothing", async () => {
		expect(await shelterOf({})).toEqual({ pets: [{ cost: 0 }, { cost: PetFreeConstants.FREE_FEISTY_COST }] });
	});

	it("tells what the member lacks to pay", async () => {
		expect((await shelterOf({ money: 480 })).pets).toEqual([
			{ cost: 0 }, {
				cost: PetFreeConstants.FREE_FEISTY_COST, missingMoney: PetFreeConstants.FREE_FEISTY_COST - 480
			}
		]);
	});

	it("tells until when a member who has just freed a pet waits, but not the elder", async () => {
		const values = { lastPetFree: new Date(NOW.getTime() - 60_000) };
		expect((await shelterOf(values)).cooldownEndsAt).toBe(NOW.getTime() - 60_000 + PetFreeConstants.FREE_COOLDOWN);
		expect(await shelterOf({
			...values, id: ELDER_ID
		})).not.toHaveProperty("cooldownEndsAt");
	});

	it("tells a newcomer until when they are on probation", async () => {
		expect((await shelterOf({ guildJoinedAt: NOW })).probationEndsAt).toBe(NOW.getTime() + GuildConstants.PROBATION_DURATION_MS);
	});

	it("is not told of an empty shelter", async () => {
		vi.mocked(GuildPets.getOfGuild).mockResolvedValue([]);
		const response: CrowniclesPacket[] = [];
		await new GuildShelterCommand().execute(response, buildPlayer({
			id: MEMBER_ID, guildId: GUILD_ID
		}));
		expect(response).toEqual([expect.any(CommandGuildShelterNoPetErrorPacket)]);
	});
});
