import {afterEach, describe, expect, it, vi} from "vitest";
import {MapCommand} from "../../../../src/commands/player/MapCommand";
import type {Player} from "../../../../src/core/database/game/models/Player";
import {MapConstants} from "../../../../../Lib/src/constants/MapConstants";
import {BlockingConstants} from "../../../../../Lib/src/constants/BlockingConstants";
import {LANGUAGE} from "../../../../../Lib/src/Language";
import {makePacket} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {CommandMapDisplayRes, CommandMapPacketReq} from "../../../../../Lib/src/packets/commands/CommandMapPacket";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor,
	CommandUtils: {DISALLOWED_EFFECTS: {NOT_STARTED_OR_DEAD: []}, WHERE: {EVERYWHERE: []}}
}));
vi.mock("../../../../src/core/maps/Maps", () => ({Maps: {isArrived: () => false}}));
const currentLink = vi.hoisted(() => ({value: {} as {forcedImage?: string}}));
vi.mock("../../../../src/data/MapLink", () => ({MapLinkDataController: {instance: {getById: () => currentLink.value}}}));
vi.mock("../../../../src/data/City", () => ({CityDataController: {instance: {getAllValues: () => []}}}));
vi.mock("../../../../src/core/missions/MissionsController", () => ({MissionsController: {update: vi.fn()}}));
const blockedFor = vi.hoisted(() => ({value: null as string | null}));
vi.mock("../../../../src/core/utils/BlockingUtils", () => ({BlockingUtils: {isPlayerBlockedWithReason: (_keycloakId: string, reason: string): boolean => blockedFor.value === reason}}));

function playerDepartingFrom(startMapId: number, destinationId: number = MapConstants.LOCATIONS_IDS.CLAIRE_DE_VILLE): Player {
	return {
		keycloakId: "player",
		mapLinkId: 1,
		getPreviousMap: () => ({id: startMapId, attribute: MapConstants.MAP_ATTRIBUTES.MAIN_CONTINENT}),
		getDestination: () => ({id: destinationId, type: "ci"})
	} as Player;
}

afterEach(() => {
	blockedFor.value = null;
	currentLink.value = {};
});

describe("first map of a newcomer", () => {
	it.each([
		{departure: 30, name: "fr_23_30_"},
		{departure: 10, name: "fr_10_23_"}
	])("names the road from $departure after its ends in increasing order", async ({departure, name}) => {
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, playerDepartingFrom(departure), makePacket(CommandMapPacketReq, {language: LANGUAGE.FRENCH}));
		expect(response[0].mapLink.name).toBe(name);
	});

	it("uses the available destination map instead of a missing castle-to-city image", async () => {
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, playerDepartingFrom(MapConstants.LOCATIONS_IDS.RECEPTION_ROOM), makePacket(CommandMapPacketReq, {language: LANGUAGE.FRENCH}));
		expect(response[0].mapLink).toEqual({name: "fr_23_", fallback: "en_23_", forced: false});
	});

	it("preserves the normal route image on later journeys", async () => {
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, playerDepartingFrom(MapConstants.LOCATIONS_IDS.HOWLING_WOODS), makePacket(CommandMapPacketReq, {language: LANGUAGE.FRENCH}));
		expect(response[0].mapLink).toEqual({name: "fr_22_23_", fallback: "en_22_23_", forced: false});
	});
});

describe("language of the pictures", () => {
	it.each(LANGUAGE.LANGUAGES)("only asks for a picture that is drawn (%s)", async language => {
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, playerDepartingFrom(MapConstants.LOCATIONS_IDS.HOWLING_WOODS), makePacket(CommandMapPacketReq, {language}));
		expect(response[0].mapLink.name).toBe(language === LANGUAGE.FRENCH ? "fr_22_23_" : "en_22_23_");
	});

	it("shows the haunted road in the only language it is drawn in", async () => {
		currentLink.value = {forcedImage: "halloween_map"};
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, {
			keycloakId: "player",
			mapLinkId: 1,
			getPreviousMap: () => ({id: 40, attribute: MapConstants.MAP_ATTRIBUTES.HAUNTED}),
			getDestination: () => ({id: 14, type: "la"})
		} as Player, makePacket(CommandMapPacketReq, {language: LANGUAGE.GERMAN}));
		expect(response[0].mapLink).toEqual({name: "halloween_map_fr", forced: true});
	});
});

describe("map from the arrival event to the choice of the next destination", () => {
	it.each([
		{
			name: "the Halloween map after a haunted road",
			link: {forcedImage: "halloween_map"},
			departure: {id: 39, attribute: MapConstants.MAP_ATTRIBUTES.HAUNTED},
			destination: {id: 40, type: "hauntedHouse"},
			expected: {name: "halloween_map_fr", forced: true}
		},
		{
			name: "the location's own picture when it has one",
			link: {forcedImage: "road_to_boat"},
			departure: {id: 1005, attribute: MapConstants.MAP_ATTRIBUTES.PVE_ISLAND},
			destination: {id: 1999, type: "pveExit", forcedImage: "boat_left"},
			expected: {name: "boat_left", forced: true}
		}
	])("shows $name on arrival, from the forced maps", async ({link, departure, destination, expected}) => {
		blockedFor.value = BlockingConstants.REASONS.CHOOSE_DESTINATION;
		currentLink.value = link;
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, {
			keycloakId: "player",
			mapLinkId: 1,
			getPreviousMap: () => departure,
			getDestination: () => destination
		} as Player, makePacket(CommandMapPacketReq, {language: LANGUAGE.FRENCH}));
		expect(response[0].mapLink).toEqual(expected);
	});
	it.each([
		BlockingConstants.REASONS.REPORT,
		BlockingConstants.REASONS.CHOOSE_DESTINATION
	])("shows the player at the reached location rather than on the finished road, held by %s", async reason => {
		blockedFor.value = reason;
		const response: CommandMapDisplayRes[] = [];
		await new MapCommand().execute(response, playerDepartingFrom(MapConstants.LOCATIONS_IDS.HOWLING_WOODS), makePacket(CommandMapPacketReq, {language: LANGUAGE.FRENCH}));
		expect(response[0].hasArrived).toBe(true);
		expect(response[0].mapLink).toEqual({name: "fr_23_", fallback: "en_23_", forced: false});
	});
});
