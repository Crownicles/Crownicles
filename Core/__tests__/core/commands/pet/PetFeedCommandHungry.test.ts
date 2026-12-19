import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));

vi.mock("../../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: vi.fn()
}));

import PetFeedCommand from "../../../../src/commands/pet/PetFeedCommand";
import Player from "../../../../src/core/database/game/models/Player";
import {
	PetEntities, PetEntity
} from "../../../../src/core/database/game/models/PetEntity";
import {
	Guild, Guilds
} from "../../../../src/core/database/game/models/Guild";
import { PlayerMissionsInfos } from "../../../../src/core/database/game/models/PlayerMissionsInfo";
import { PetUtils } from "../../../../src/core/utils/PetUtils";
import { ReactionCollectorController } from "../../../../src/core/utils/ReactionsCollector";
import { withLockedEntities } from "../../../../../Lib/src/locks/withLockedEntities";
import {
	CLS_TRANSACTION_KEY, runInChildContext
} from "../../../../../Lib/src/locks/CLSNamespace";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorCreationPacket, ReactionCollectorReactPacket, ReactionCollectorRefuseReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorPetFeedWithGuildFoodReaction } from "../../../../../Lib/src/packets/interaction/ReactionCollectorPetFeedWithGuild";
import {
	CommandPetFeedRationEatenOutcome, CommandPetFeedRationEatenPacket, CommandPetFeedSuccessPacket
} from "../../../../../Lib/src/packets/commands/CommandPetFeedPacket";
import { PlayerAlterationEndedPacket } from "../../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PetFood } from "../../../../../Lib/src/types/PetFood";
import { OwnedPet } from "../../../../../Lib/src/types/OwnedPet";
import { Effect } from "../../../../../Lib/src/types/Effect";
import {
	ALTERATION_REMEDIES, AlterationConstants
} from "../../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../../Lib/src/constants/LogsConstants";
import { RandomUtils } from "../../../../../Lib/src/utils/RandomUtils";
import {
	KEYCLOAK_ID, PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../../database/models/PlayerRowFixture";

// The sheet asks where to find the cooked remedies, which reads the inventory and the recipes: none known here
vi.mock("../../../../src/core/alterations/CookedRemedies", async importOriginal => ({
	...await importOriginal<typeof import("../../../../src/core/alterations/CookedRemedies")>(),
	getCookedRemedyLocation: vi.fn((_player: unknown, remedy: string) => Promise.resolve({
		remedy, potionId: 0, availability: "recipeUnknown"
	}))
}));

const NOW = Date.UTC(2026, 10, 21, 12);
const MINUTE_MS = 60_000;
const PET_ID = 5;
const GUILD_ID = 3;

const OWNED_PET: OwnedPet = {
	typeId: 1,
	nickname: "Rex",
	rarity: 1,
	sex: "m",
	loveLevel: 3,
	force: 8,
	feedDelay: 3
};

type TestPet = {
	id: number;
	typeId: number;
	lovePoints: number;
	hungrySince: Date | null;
	getFeedCooldown: () => number;
	asOwnedPet: () => OwnedPet;
	changeLovePoints: ReturnType<typeof vi.fn>;
	save: ReturnType<typeof vi.fn>;
};

type TestGuild = Record<PetFood, number> & {
	id: number;
	pantryLevel: number;
	getDataValue: (food: PetFood) => number;
	removeFood: ReturnType<typeof vi.fn>;
	save: ReturnType<typeof vi.fn>;
};

const harness = setupPlayerRowHarness();
const logAlteration = vi.fn().mockResolvedValue(undefined);
let pet: TestPet;
let guild: TestGuild;

function createPet(): TestPet {
	const created: TestPet = {
		id: PET_ID,
		typeId: OWNED_PET.typeId,
		lovePoints: 10,
		hungrySince: null,
		getFeedCooldown: () => 0,
		asOwnedPet: () => OWNED_PET,
		changeLovePoints: vi.fn((parameters: { amount: number }) => {
			created.lovePoints += parameters.amount;
			return Promise.resolve();
		}),
		save: vi.fn().mockResolvedValue(undefined)
	};
	return created;
}

function createGuild(): TestGuild {
	const created = {
		id: GUILD_ID,
		pantryLevel: 1,
		[PetFood.CANDY]: 2,
		[PetFood.SALAD]: 2,
		[PetFood.MEAT]: 2,
		[PetFood.ULTIMATE]: 2,
		getDataValue: (food: PetFood): number => created[food],
		removeFood: vi.fn((food: PetFood, amount: number) => {
			created[food] -= amount;
		}),
		save: vi.fn().mockResolvedValue(undefined)
	};
	return created;
}

/**
 * The row the lock hands, by locked model: the player row of the harness, the pet, the guild and the missions
 */
function lockedRow(model: unknown, player: Player): unknown {
	const rows = new Map<unknown, unknown>([
		[Player, player],
		[PetEntity, pet],
		[Guild, guild]
	]);
	return rows.get(model) ?? {};
}

function starvingSince(startOffset: number, values: PlayerValues = {}): PlayerValues {
	return {
		petId: PET_ID,
		guildId: GUILD_ID,
		money: 1000,
		affectionId: Effect.STARVING.id,
		affectionStartDate: new Date(NOW + startOffset),
		affectionEndDate: new Date(NOW + startOffset + Effect.STARVING.timeMinutes * MINUTE_MS),
		affectionLastsUntilTrigger: true,
		affectionHealthLost: 0,
		...values
	};
}

async function openFeed(values: PlayerValues): Promise<ReactionCollectorCreationPacket> {
	harness.row = {
		...harness.row,
		...values
	};
	const context = { keycloakId: KEYCLOAK_ID } as PacketContext;
	const opening: CrowniclesPacket[] = [];
	await new PetFeedCommand().execute(opening, harness.caller(), {} as never, context);
	const collector = opening.find((packet): packet is ReactionCollectorCreationPacket => packet instanceof ReactionCollectorCreationPacket);
	if (!collector) {
		throw new Error("The command did not open the feeding menu");
	}
	return collector;
}

async function choose(collector: ReactionCollectorCreationPacket, pick: (reaction: ReactionCollectorCreationPacket["reactions"][number]) => boolean): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await ReactionCollectorController.reactPacket(response, makePacket(ReactionCollectorReactPacket, {
		id: collector.id,
		keycloakId: KEYCLOAK_ID,
		reactionIndex: collector.reactions.findIndex(pick)
	}));
	return response;
}

async function feedFromGuild(values: PlayerValues, food: PetFood): Promise<CrowniclesPacket[]> {
	return choose(await openFeed(values), reaction => (reaction.data as ReactionCollectorPetFeedWithGuildFoodReaction).food === food);
}

async function buyTreat(values: PlayerValues): Promise<CrowniclesPacket[]> {
	return choose(await openFeed({
		...values,
		guildId: null
	}), reaction => reaction.type === ReactionCollectorAcceptReaction.name);
}

function rationEaten(response: CrowniclesPacket[]): CommandPetFeedRationEatenPacket | undefined {
	return response.find((packet): packet is CommandPetFeedRationEatenPacket => packet instanceof CommandPetFeedRationEatenPacket);
}

function expectPetNotFed(): void {
	expect(pet.changeLovePoints).not.toHaveBeenCalled();
	expect(pet.hungrySince).toBeNull();
	expect(pet.save).not.toHaveBeenCalled();
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	useLogsDatabase({
		...harness.logs,
		logAlteration
	});
	logAlteration.mockClear();
	pet = createPet();
	guild = createGuild();

	// A save persists the row the next lock reads
	vi.spyOn(Player.prototype, "save").mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		for (const field of this.changed() || []) {
			this.changed(field as keyof Player, false);
		}
		return Promise.resolve(this);
	});
	vi.spyOn(PetEntities, "getById").mockResolvedValue(pet as never);
	vi.spyOn(PetUtils, "isPetOnExpedition").mockResolvedValue(false);
	vi.spyOn(Guilds, "getById").mockResolvedValue(guild as never);
	vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({} as never);
	vi.mocked(withLockedEntities).mockImplementation((keys, body) => runInChildContext({ [CLS_TRANSACTION_KEY]: {} }, () => {
		const player = harness.caller();
		return body(keys.map(key => lockedRow(key.model, player)) as never);
	}));
});

describe("feeding the pet while hungry", () => {
	it.each([GUILD_ID, null])("warns before committing a ration and lets the owner refuse (guild %s)", async guildId => {
		const collector = await openFeed(starvingSince(-10 * MINUTE_MS, { guildId }));
		expect(collector.data.data).toMatchObject({ ownerEatsRation: true });
		await choose(collector, reaction => reaction.type === ReactionCollectorRefuseReaction.name);
		expect(guild.removeFood).not.toHaveBeenCalled();
		expect(harness.row.money).toBe(1000);
		expect(harness.row.rationEatenAt ?? null).toBeNull();
		expectPetNotFed();
	});

	it("does not warn after the first ration of the same hunger", async () => {
		const collector = await openFeed(starvingSince(-10 * MINUTE_MS, { rationEatenAt: new Date(NOW - MINUTE_MS) }));
		expect(collector.data.data).not.toMatchObject({ ownerEatsRation: true });
		await choose(collector, reaction => reaction.type === ReactionCollectorRefuseReaction.name);
	});

	it.each([PetFood.MEAT, PetFood.SALAD])("makes the character sick with the %s of the guild they eat instead of the pet", async food => {
		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS), food);

		expect(rationEaten(response)).toMatchObject({
			pet: OWNED_PET,
			food,
			outcome: CommandPetFeedRationEatenOutcome.SICK,
			affectionId: harness.row.affectionId
		});
		expect(logAlteration).toHaveBeenCalledWith(KEYCLOAK_ID, Effect.SICK.id, NumberChangeReason.PET_FEED, Effect.SICK.timeMinutes);
		expect(harness.row.rationEatenAt).toEqual(new Date(NOW));
		expect(guild[food]).toBe(1);
		expect(guild.save).toHaveBeenCalled();
		expectPetNotFed();
	});

	it("cures the hunger once in a while with the ultimate soup, as a meal", async () => {
		const bool = vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);

		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS), PetFood.ULTIMATE);

		expect(bool).toHaveBeenCalledWith(AlterationConstants.HUNGRY_ULTIMATE_FOOD_CURE_CHANCE);
		expect(rationEaten(response)?.outcome).toBe(CommandPetFeedRationEatenOutcome.HUNGER_CURED);
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(response).toContainEqual(expect.objectContaining({
			constructor: PlayerAlterationEndedPacket,
			alterationId: Effect.STARVING.id,
			cause: ALTERATION_REMEDIES.MEAL
		}));
		expect(guild[PetFood.ULTIMATE]).toBe(1);
		expectPetNotFed();
	});

	it("leaves the character hungry for more when the ultimate soup does not cure them", async () => {
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);

		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS), PetFood.ULTIMATE);

		expect(rationEaten(response)).toMatchObject({ outcome: CommandPetFeedRationEatenOutcome.STILL_HUNGRY });
		expect(rationEaten(response)?.affectionId).toBeUndefined();
		expect(harness.row.affectionId).toBe(Effect.STARVING.id);
		expect(harness.row.rationEatenAt).toEqual(new Date(NOW));
		expect(response.some(packet => packet instanceof PlayerAlterationEndedPacket)).toBe(false);
		expectPetNotFed();
	});

	it("makes the character spit out the treat they paid for, without any other effect", async () => {
		const response = await buyTreat(starvingSince(-10 * MINUTE_MS));

		expect(rationEaten(response)).toMatchObject({
			food: PetFood.CANDY, outcome: CommandPetFeedRationEatenOutcome.SPAT_OUT
		});
		expect(harness.row.money).toBeLessThan(1000);
		expect(harness.row.affectionId).toBe(Effect.STARVING.id);
		expect(harness.row.rationEatenAt).toEqual(new Date(NOW));
		expect(logAlteration).not.toHaveBeenCalled();
		expectPetNotFed();
	});

	it("feeds the pet the next rations of the same hunger", async () => {
		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS, { rationEatenAt: new Date(NOW - 5 * MINUTE_MS) }), PetFood.MEAT);

		expect(rationEaten(response)).toBeUndefined();
		expect(response.some(packet => packet instanceof CommandPetFeedSuccessPacket)).toBe(true);
		expect(pet.changeLovePoints).toHaveBeenCalled();
		expect(pet.hungrySince).toEqual(new Date(NOW));
		expect(harness.row.affectionId).toBe(Effect.STARVING.id);
	});

	it("makes the character eat the first ration of a new hunger again", async () => {
		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS, { rationEatenAt: new Date(NOW - 60 * MINUTE_MS) }), PetFood.MEAT);

		expect(rationEaten(response)?.outcome).toBe(CommandPetFeedRationEatenOutcome.SICK);
		expectPetNotFed();
	});

	it("counts the ration that started the current hunger as eaten, when it turned the hunger into another one", async () => {
		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS, { rationEatenAt: new Date(NOW - 10 * MINUTE_MS) }), PetFood.MEAT);

		expect(rationEaten(response)).toBeUndefined();
		expect(pet.changeLovePoints).toHaveBeenCalled();
	});

	it("feeds the pet of a player whose affection is not a hunger", async () => {
		const response = await feedFromGuild(starvingSince(-10 * MINUTE_MS, { affectionId: Effect.HURT.id }), PetFood.MEAT);

		expect(rationEaten(response)).toBeUndefined();
		expect(pet.changeLovePoints).toHaveBeenCalled();
		expect(harness.row.rationEatenAt ?? null).toBeNull();
	});
});
