import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));

import PetCommand from "../../../../src/commands/pet/PetCommand";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import {
	PetEntities, PetEntity
} from "../../../../src/core/database/game/models/PetEntity";
import {
	PetExpedition, PetExpeditions
} from "../../../../src/core/database/game/models/PetExpedition";
import {
	PlayerTalismans, PlayerTalismansManager
} from "../../../../src/core/database/game/models/PlayerTalismans";
import { MapCache } from "../../../../src/core/maps/MapCache";
import { PetDataController } from "../../../../src/data/Pet";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandPetPacketReq, CommandPetPacketRes
} from "../../../../../Lib/src/packets/commands/CommandPetPacket";
import { ExpeditionConstants } from "../../../../../Lib/src/constants/ExpeditionConstants";
import { PetConstants } from "../../../../../Lib/src/constants/PetConstants";
import {
	buildPlayer, PlayerValues
} from "../../database/models/PlayerRowFixture";
import { describePackets } from "../../report/CityHandlerFixture";
import { loadMapCache } from "../guild/GuildFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const PET_ID = 5;
const PET_TYPE_ID = 1;
const OTHER_KEYCLOAK_ID = "other";
const FEED_COOLDOWN = PetConstants.BREED_COOLDOWN * PetDataController.instance.getById(PET_TYPE_ID)!.feedDelay;
const { ERROR_CODES } = ExpeditionConstants;

let pet: PetEntity;
let hasTalisman: boolean;
let expedition: PetExpedition | null;

function owner(values: PlayerValues = {}): Player {
	return buildPlayer({
		petId: PET_ID, mapLinkId: MapCache.continentMapLinks[0], ...values
	});
}

async function show(player: Player, askedPlayer: CommandPetPacketReq["askedPlayer"] = {}): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await new PetCommand().execute(response, player, makePacket(CommandPetPacketReq, { askedPlayer }));
	return response;
}

async function showOwnPet(values: PlayerValues = {}): Promise<CommandPetPacketRes> {
	const [packet] = await show(owner(values));
	expect(packet).toBeInstanceOf(CommandPetPacketRes);
	return packet as CommandPetPacketRes;
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	await loadMapCache();
	hasTalisman = true;
	expedition = null;

	// A pet that has just eaten and loves its owner enough to leave
	pet = Object.assign(Object.create(PetEntity.prototype) as PetEntity, {
		id: PET_ID,
		typeId: PET_TYPE_ID,
		nickname: "Rex",
		sex: "m",
		lovePoints: ExpeditionConstants.REQUIREMENTS.MIN_LOVE_POINTS,
		hungrySince: new Date(NOW)
	});
	vi.spyOn(PetEntities, "getById").mockImplementation(id => Promise.resolve(id === PET_ID ? pet : null));
	vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockImplementation(() => Promise.resolve(expedition));
	vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockImplementation(() => Promise.resolve({ hasTalisman } as PlayerTalismans));
	vi.spyOn(Players, "getByKeycloakId").mockImplementation(keycloakId => Promise.resolve(keycloakId === OTHER_KEYCLOAK_ID
		? owner({
			id: 8, keycloakId: OTHER_KEYCLOAK_ID
		})
		: null));
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("showing a pet", () => {
	it("tells when the asked player or their pet does not exist", async () => {
		const notFound = [["CommandPetPetNotFound", {}]];
		expect(describePackets(await show(owner(), { keycloakId: "nobody" }))).toEqual(notFound);
		expect(describePackets(await show(owner({ petId: null })))).toEqual(notFound);
	});

	it("does not tell the private details of the pet of someone else", async () => {
		const [packet] = await show(owner({ petId: null }), { keycloakId: OTHER_KEYCLOAK_ID }) as CommandPetPacketRes[];

		expect(packet).toMatchObject({
			askedKeycloakId: OTHER_KEYCLOAK_ID, pet: { nickname: "Rex" }
		});
		expect(packet.hasTalisman).toBeUndefined();
		expect(packet.feedAvailableAt).toBeUndefined();
		expect(packet.expeditionBlocker).toBeUndefined();
	});
});

describe("showing one's own pet", () => {
	it("tells when it can eat again, and that nothing keeps it from leaving", async () => {
		const packet = await showOwnPet();

		expect(packet.hasTalisman).toBe(true);
		expect(packet.feedAvailableAt).toBe(NOW + FEED_COOLDOWN);
		expect(packet.expeditionBlocker).toBeUndefined();
	});

	it.each<[string, () => PlayerValues, string]>([
		[
			"has no talisman, whatever else is wrong", (): PlayerValues => {
				hasTalisman = false;
				pet.lovePoints = 0;
				return {};
			}, ERROR_CODES.NO_TALISMAN
		],
		[
			"is not loved enough", (): PlayerValues => {
				pet.lovePoints = ExpeditionConstants.REQUIREMENTS.MIN_LOVE_POINTS - 1;
				return {};
			}, ERROR_CODES.INSUFFICIENT_LOVE
		],
		["is away from the continent", (): PlayerValues => ({ mapLinkId: MapCache.pveIslandMapLinks[0] }), ERROR_CODES.NOT_ON_CONTINENT]
	])("tells why it cannot leave when it %s", async (_reason, change, blocker) => {
		expect((await showOwnPet(change())).expeditionBlocker).toBe(blocker);
	});

	it.each([
		["has just become hungry", new Date(NOW - FEED_COOLDOWN)],
		["was never fed", null]
	])("can be fed right now, but not leave, when it %s", async (_reason, hungrySince) => {
		Object.assign(pet, { hungrySince });

		const packet = await showOwnPet();

		expect(packet.feedAvailableAt).toBeUndefined();
		expect(packet.expeditionBlocker).toBe(ERROR_CODES.PET_HUNGRY);
	});

	it("tells the expedition in progress instead of what would keep the pet from leaving", async () => {
		pet.lovePoints = 0;
		expedition = {
			status: ExpeditionConstants.STATUS.IN_PROGRESS,
			startDate: new Date(NOW - 1_000),
			endDate: new Date(NOW + 5_000),
			riskRate: 10,
			difficulty: 20,
			locationType: ExpeditionConstants.EXPEDITION_LOCATION_TYPES.FOREST,
			mapLocationId: 4,
			foodConsumed: 2
		} as PetExpedition;

		const packet = await showOwnPet();

		expect(packet.expeditionInProgress).toEqual({
			startTime: NOW - 1_000,
			endTime: NOW + 5_000,
			riskRate: 10,
			difficulty: 20,
			locationType: ExpeditionConstants.EXPEDITION_LOCATION_TYPES.FOREST,
			mapLocationId: 4,
			foodConsumed: 2
		});
		expect(packet.expeditionBlocker).toBeUndefined();
	});
});
