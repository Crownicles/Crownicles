import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { GardenCommand } from "../../../../src/commands/player/GardenCommand";
import { Homes } from "../../../../src/core/database/game/models/Home";
import { InventorySlots } from "../../../../src/core/database/game/models/InventorySlot";
import { PlayerTalismansManager } from "../../../../src/core/database/game/models/PlayerTalismans";
import { MapLocationDataController } from "../../../../src/data/MapLocation";
import { TravelTime } from "../../../../src/core/maps/TravelTime";
import { BlockingUtils } from "../../../../src/core/utils/BlockingUtils";
import {
	buildGardenData, handleGardenCompostReaction, handleGardenHarvest, handleGardenWater, handleGardenPlant
} from "../../../../src/core/report/ReportGardenService";
import {
	CommandGardenClosedRes, CommandGardenNoAccessRes, GardenNoAccessReason, CommandGardenInfoRes
} from "../../../../../Lib/src/packets/commands/CommandGardenPacket";
import { GardenAccessMode } from "../../../../../Lib/src/types/GardenAccessMode";
import { ReactionCollectorGardenCompostReaction } from "../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {GardenOperation} from "../../../../../Lib/src/types/Garden";
import { Effect } from "../../../../../Lib/src/types/Effect";

const reactionCollectorMockState = vi.hoisted(() => ({
	endCallback: undefined as ((collector: {
		getFirstReaction: () => {
			reaction: {
				type: string;
				data: unknown;
			};
		} | null;
	}, response: unknown[]) => unknown) | undefined
}));

const gardenLockMockState = vi.hoisted(() => ({player: undefined as unknown}));

vi.mock("../../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<object>(),
	withLockedEntities: vi.fn((_keys: unknown, body: (models: unknown[]) => unknown) => body([gardenLockMockState.player]))
}));
vi.mock("../../../../src/core/database/game/models/PlayerMissionsInfo", () => ({default: {lockKey: vi.fn()}, PlayerMissionsInfos: {getOfPlayer: vi.fn()}}));

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: {
			NOT_STARTED_OR_DEAD: []
		},
		WHERE: {
			EVERYWHERE: []
		}
	}
}));

vi.mock("../../../../src/core/database/game/models/Home");
vi.mock("../../../../src/core/database/game/models/InventorySlot");
vi.mock("../../../../src/core/database/game/models/PlayerTalismans");
vi.mock("../../../../src/data/City");
vi.mock("../../../../src/data/MapLocation");
vi.mock("../../../../src/core/maps/TravelTime");
vi.mock("../../../../src/core/utils/BlockingUtils");
vi.mock("../../../../src/core/report/ReportGardenService", () => ({
	buildGardenData: vi.fn(),
	handleGardenCompostReaction: vi.fn(),
	handleGardenHarvest: vi.fn(),
	handleGardenWater: vi.fn(),
	handleGardenPlant: vi.fn()
}));
vi.mock("../../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(_collector: unknown, _context: unknown, _options: unknown, endCallback: typeof reactionCollectorMockState.endCallback) {
			reactionCollectorMockState.endCallback = endCallback;
		}

		block(): this {
			return this;
		}

		build(): { type: string } {
			return { type: "ReactionCollectorCityPacket" };
		}
	}
}));
vi.mock("../../../../../Lib/src/packets/CrowniclesPacket", () => ({
	CrowniclesPacket: class {},
	PacketContext: class {},
	PacketDirection: {
		NONE: 0,
		FRONT_TO_BACK: 1,
		BACK_TO_FRONT: 2
	},
	sendablePacket: vi.fn(() => () => {}),
	makePacket: vi.fn((PacketType, data) => ({
		type: PacketType.name,
		data
	}))
}));

describe("GardenCommand", () => {
	const player = {
		id: 42,
		keycloakId: "player-keycloak-id",
		mapLinkId: 3,
		startTravelDate: new Date(0),
		getDestinationId: vi.fn(() => 7),
		getCurrentCityId: vi.fn(() => null as string | null),
		getCumulativeEnergy: vi.fn(() => 100),
		getMaxCumulativeEnergy: vi.fn(() => 200),
		getHealth: vi.fn(() => 50),
		getMaxHealth: vi.fn(() => 100),
		getActivity: vi.fn(() => Effect.NO_EFFECT),
		effectRemainingTime: vi.fn(() => 0),
		getAffection: vi.fn(() => null),
		affectionRemainingTime: vi.fn(() => 0)
	};
	const talismans = { hasRemoteHarvestTalisman: false };
	const context = {};

	beforeEach(() => {
		vi.clearAllMocks();
		gardenLockMockState.player = player;
		reactionCollectorMockState.endCallback = undefined;
		talismans.hasRemoteHarvestTalisman = false;
		player.startTravelDate = new Date(0);
		player.getActivity.mockReturnValue(Effect.NO_EFFECT);
		vi.mocked(PlayerTalismansManager.getOfPlayer).mockResolvedValue(talismans as never);

		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValue([]);
		vi.mocked(InventorySlots.slotsToActiveObjects).mockReturnValue({} as never);
		vi.mocked(TravelTime.getTravelDataSimplified).mockReturnValue({
			travelStartTime: 1_700_000_000_000
		} as never);
		vi.mocked(MapLocationDataController.instance.getById).mockReturnValue({
			type: "city"
		} as never);
		vi.mocked(buildGardenData).mockResolvedValue({
			plots: [],
			plantStorage: [],
			hasSeed: false,
			seedPlantId: 0,
			totalPlots: 1,
			accessMode: GardenAccessMode.FULL,
			wateringAvailableAt: null,
			eligibility: {canHarvest: false, canWaterGarden: false, canPlantSeed: false, canCompost: true}
		} as never);
		vi.mocked(BlockingUtils.unblockPlayer).mockResolvedValue();
	});

	it("responds with NO_HOME when the player owns no home", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue(null as never);

		const response: { type: string; data: { reason: string } }[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response).toHaveLength(1);
		expect(response[0].type).toBe(CommandGardenNoAccessRes.name);
		expect(response[0].data.reason).toBe(GardenNoAccessReason.NO_HOME);
	});

	it("responds with NO_GARDEN when the home has no garden plots", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 0 }
			})
		} as never);

		const response: { type: string; data: { reason: string } }[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response[0].data.reason).toBe(GardenNoAccessReason.NO_GARDEN);
	});

	it("responds with NO_TALISMAN when the player is away and lacks the talisman", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("other-city");

		const response: { type: string; data: { reason: string } }[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response[0].data.reason).toBe(GardenNoAccessReason.NO_TALISMAN);
	});

	it("builds a garden-only collector with FULL access when the player is in their home city", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("coco");

		const response: unknown[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response).toHaveLength(1);
		expect(buildGardenData).toHaveBeenCalledWith(
			expect.any(Object),
			expect.any(Object),
			player,
			GardenAccessMode.FULL
		);
	});

	it("refuses full access while the player is travelling to their home city", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("coco");
		player.startTravelDate = new Date();

		const response: { type: string; data: { reason: string } }[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response[0].data.reason).toBe(GardenNoAccessReason.NO_TALISMAN);
		expect(buildGardenData).not.toHaveBeenCalled();
	});

	it("builds a garden-only collector with READ_ONLY access when the player is away with the talisman", async () => {
		talismans.hasRemoteHarvestTalisman = true;
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("other-city");

		const response: unknown[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response).toHaveLength(1);
		expect(buildGardenData).toHaveBeenCalledWith(
			expect.any(Object),
			expect.any(Object),
			player,
			GardenAccessMode.READ_ONLY
		);
	});

	it.each([Effect.SLEEPING, Effect.JAILED])("lets a player out of action (%s) only look at the garden", async activity => {
		talismans.hasRemoteHarvestTalisman = true;
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("coco");
		player.getActivity.mockReturnValue(activity as never);

		await new GardenCommand().execute([] as never, player as never, {} as never, context as never);

		expect(buildGardenData).toHaveBeenCalledWith(
			expect.any(Object),
			expect.any(Object),
			player,
			GardenAccessMode.VIEW_ONLY
		);
	});

	it("keeps the full garden for a busy player", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("coco");
		player.getActivity.mockReturnValue(Effect.OCCUPIED as never);

		await new GardenCommand().execute([] as never, player as never, {} as never, context as never);

		expect(buildGardenData).toHaveBeenCalledWith(expect.any(Object), expect.any(Object), player, GardenAccessMode.FULL);
	});

	it("still refuses a player out of action away from home without the talisman", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("other-city");
		player.getActivity.mockReturnValue(Effect.SLEEPING as never);

		const response: { type: string; data: { reason: string } }[] = [];
		await new GardenCommand().execute(response as never, player as never, {} as never, context as never);

		expect(response[0].data.reason).toBe(GardenNoAccessReason.NO_TALISMAN);
	});

	it("handles compost reactions from the garden-only collector", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({
			id: 1,
			level: 2,
			cityId: "coco",
			getLevel: () => ({
				features: { gardenPlots: 1 }
			})
		} as never);
		player.getCurrentCityId.mockReturnValue("coco");

		await new GardenCommand().execute([] as never, player as never, {} as never, context as never);

		const response: unknown[] = [];
		await reactionCollectorMockState.endCallback!(
			{
				getFirstReaction: () => ({
					reaction: {
						type: ReactionCollectorGardenCompostReaction.name,
						data: {
							plantId: 1,
							quantity: 1
						}
					}
				})
			},
			response
		);

		expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith(
			player.keycloakId,
			expect.any(String)
		);
		expect(handleGardenCompostReaction).toHaveBeenCalledWith(player, 1, 1, response);
		expect(response).not.toContainEqual(expect.objectContaining({ type: CommandGardenClosedRes.name }));
	});

	it("returns explicit home access errors for direct garden reads", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue(null);
		const response: unknown[] = [];
		await new GardenCommand().info(response as never, player as never);
		expect(response).toEqual([{type: CommandGardenNoAccessRes.name, data: {reason: GardenNoAccessReason.NO_HOME}}]);
	});

	it("builds only affordable compost quantities from actual plant storage", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({id: 1, level: 2, cityId: "coco", getLevel: () => ({features: {gardenPlots: 1}})} as never);
		player.getCurrentCityId.mockReturnValue("coco");
		const garden = await buildGardenData({} as never, {} as never, player as never);
		vi.mocked(buildGardenData).mockResolvedValue({...garden, plantStorage: [{plantId: 1, quantity: 2, maxCapacity: 8}, {plantId: 2, quantity: 6, maxCapacity: 8}]});
		const response: unknown[] = [];
		await new GardenCommand().info(response as never, player as never);
		expect(response).toEqual([expect.objectContaining({type: CommandGardenInfoRes.name, data: expect.objectContaining({compostOffers: [{plantId: 1, quantity: 1}, {plantId: 2, quantity: 1}, {plantId: 2, quantity: 5}]})})]);
	});

	it.each<GardenOperation>([{type: "water"}, {type: "plant", gardenSlot: 0}, {type: "compost", plantId: 1, quantity: 1}])("refuses $type remotely even with the harvest talisman", async operation => {
		talismans.hasRemoteHarvestTalisman = true;
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({id: 1, level: 2, cityId: "coco", getLevel: () => ({features: {gardenPlots: 1}})} as never);
		player.getCurrentCityId.mockReturnValue("other-city");
		const response: unknown[] = [];
		await new GardenCommand().action(response as never, player as never, {operation});
		expect(response).toContainEqual(expect.objectContaining({data: {error: "notAtHome"}}));
		expect(handleGardenPlant).not.toHaveBeenCalled();
		expect(handleGardenWater).not.toHaveBeenCalled();
		expect(handleGardenCompostReaction).not.toHaveBeenCalled();
		expect(handleGardenHarvest).not.toHaveBeenCalled();
	});
});
