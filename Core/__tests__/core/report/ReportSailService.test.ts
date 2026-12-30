import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportReinforceSailAcceptPacketRes,
	CommandReportReinforceSailRefusePacketRes,
	CommandReportReinforceSailUnavailablePacketRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ReactionCollectorReinforceSail, ReactionCollectorReinforceSailData
} from "../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { SAIL_DAMAGES } from "../../../../Lib/src/constants/SailConstants";
import { MaterialQuantity } from "../../../../Lib/src/types/MaterialQuantity";
import {
	Material, Materials
} from "../../../src/core/database/game/models/Material";
import { Player } from "../../../src/core/database/game/models/Player";
import { MapCache } from "../../../src/core/maps/MapCache";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import {
	buildSailData, getSailDamage, offerToReinforceSail, pickSailMaterials
} from "../../../src/core/report/ReportSailService";

type EndCallback = (collector: { getFirstReaction: () => unknown }, response: CrowniclesPacket[]) => Promise<void>;

const collectorMock = vi.hoisted(() => ({
	create: vi.fn(), block: vi.fn()
}));

vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(...parameters: unknown[]) {
			collectorMock.create(...parameters);
		}

		block(...parameters: unknown[]): this {
			collectorMock.block(...parameters);
			return this;
		}

		build(): string {
			return "offer";
		}
	}
}));

vi.mock("../../../src/core/utils/BlockingUtils", () => ({ BlockingUtils: { unblockPlayer: vi.fn() } }));

// Real data: the boat from the island to the continent lasts 8 minutes
const RETURN_BOAT = 1999;
const OUTWARD_BOAT = 1000;
const MINUTE = 60_000;
const NOW = new Date("2026-12-23T12:00:00Z").valueOf();

const CLOTH = 20;
const COTTON = 25;
const LINEN = 37;
const SILK_MESH = 75;
const RAW_IRON = 70;
const context = {} as PacketContext;

function sailingPlayer(overrides: Record<string, unknown> = {}): Player {
	return {
		id: 1,
		keycloakId: "sailor",
		mapLinkId: RETURN_BOAT,
		startTravelDate: new Date(NOW - 2 * MINUTE),
		effectEndDate: new Date(0),
		effectDuration: 0,
		currentEffectFinished: () => true,
		save: vi.fn().mockResolvedValue(undefined),
		...overrides
	} as unknown as Player;
}

function own(...stock: MaterialQuantity[]): void {
	vi.spyOn(Materials, "getPlayerMaterials").mockResolvedValue(stock as unknown as Material[]);
}

function material(materialId: number, quantity: number): MaterialQuantity {
	return {
		materialId, quantity
	};
}

describe("pickSailMaterials", () => {
	it("takes the material the player owns the most of", () => {
		expect(pickSailMaterials([material(CLOTH, 3), material(LINEN, 9), material(COTTON, 5)])).toEqual([material(LINEN, 2)]);
	});

	it("completes with another material when one is not enough", () => {
		expect(pickSailMaterials([material(LINEN, 1), material(COTTON, 1), material(CLOTH, 0)])).toEqual([material(COTTON, 1), material(LINEN, 1)]);
	});

	it("only takes common cloth and thread", () => {
		expect(pickSailMaterials([material(SILK_MESH, 50), material(RAW_IRON, 50), material(CLOTH, 2)])).toEqual([material(CLOTH, 2)]);
		expect(pickSailMaterials([material(SILK_MESH, 50), material(RAW_IRON, 50), material(CLOTH, 1)])).toBeNull();
	});
});

describe("getSailDamage", () => {
	const DEPARTURE = 1_800_000_000_000;

	function damageAt(timestamp: number): string {
		return getSailDamage({ startTravelDate: new Date(timestamp) } as Player);
	}

	it("draws every damage depending on the departure", () => {
		expect([0, 1, 2, 3].map(seconds => damageAt(DEPARTURE + seconds * 1000))).toEqual([...SAIL_DAMAGES]);
	});

	it("ignores the milliseconds, which the database does not keep", () => {
		expect(damageAt(DEPARTURE + 999)).toBe(damageAt(DEPARTURE));
	});
});

describe("The sail of the boat leaving the PVE island", () => {
	const previousExitLinks = MapCache.boatExitMapLinks;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		MapCache.boatExitMapLinks = [RETURN_BOAT];
		own(material(LINEN, 4));
	});

	afterEach(() => {
		MapCache.boatExitMapLinks = previousExitLinks;
		vi.useRealTimers();
		vi.restoreAllMocks();
		vi.clearAllMocks();
	});

	it("tells whether the player owns enough to reinforce it", async () => {
		expect(await buildSailData(sailingPlayer(), new Date())).toEqual({ sail: { canReinforce: true } });
		own(material(LINEN, 1));
		expect(await buildSailData(sailingPlayer(), new Date())).toEqual({ sail: { canReinforce: false } });
	});

	it.each([
		["on the boat to the island", { mapLinkId: OUTWARD_BOAT }],
		["while an activity pauses the trip", { currentEffectFinished: (): boolean => false }],
		["once the boat arrived", { startTravelDate: new Date(NOW - 8 * MINUTE) }]
	])("is neither shown nor offered %s", async (_name, overrides) => {
		const response: CrowniclesPacket[] = [];
		expect(await buildSailData(sailingPlayer(overrides), new Date())).toEqual({});
		await offerToReinforceSail(sailingPlayer(overrides), context, response);
		expect(response).toEqual([]);
	});

	it("is not offered without the materials", async () => {
		own();
		const response: CrowniclesPacket[] = [];
		await offerToReinforceSail(sailingPlayer(), context, response);
		expect(response).toEqual([]);
	});

	async function answerOffer(reaction: string | null, lockedPlayer = sailingPlayer()): Promise<CrowniclesPacket[]> {
		vi.spyOn(Player, "withLocked").mockImplementation(async (_id, body) => await body(lockedPlayer as never));
		const offer: CrowniclesPacket[] = [];
		await offerToReinforceSail(sailingPlayer(), context, offer);
		expect(offer).toEqual(["offer"]);
		const response: CrowniclesPacket[] = [];
		const endCallback = collectorMock.create.mock.calls[0][3] as EndCallback;
		await endCallback({ getFirstReaction: () => reaction && { reaction: { type: reaction } } }, response);
		expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("sailor", BlockingConstants.REASONS.REPORT_REINFORCE_SAIL);
		return response;
	}

	it("spends the offered materials and brings the boat to the coast, no further", async () => {
		const consume = vi.spyOn(Materials, "consumeMaterials").mockResolvedValue(true);
		const travel = vi.spyOn(TravelTime, "timeTravelMilliseconds").mockResolvedValue(undefined);
		const lockedPlayer = sailingPlayer();

		const [answer] = await answerOffer(ReactionCollectorAcceptReaction.name, lockedPlayer);

		const [collector, , options] = collectorMock.create.mock.calls[0];
		const { data } = (collector as ReactionCollectorReinforceSail).creationPacket("id", 0, false).data as { data: ReactionCollectorReinforceSailData };
		expect(data.materials).toEqual([material(LINEN, 2)]);
		expect(data.damage).toBe(getSailDamage(lockedPlayer));
		expect(options).toEqual({
			allowedPlayerKeycloakIds: ["sailor"], reactionLimit: 1, mainPacket: false
		});
		expect(collectorMock.block).toHaveBeenCalledWith("sailor", BlockingConstants.REASONS.REPORT_REINFORCE_SAIL);
		expect(consume).toHaveBeenCalledWith(1, [material(LINEN, 2)]);
		expect(travel).toHaveBeenCalledWith(lockedPlayer, 6 * MINUTE, NumberChangeReason.REINFORCE_SAIL);
		expect(lockedPlayer.save).toHaveBeenCalledOnce();
		expect(answer).toBeInstanceOf(CommandReportReinforceSailAcceptPacketRes);
		expect(answer).toMatchObject({ damage: data.damage });
	});

	it.each([ReactionCollectorRefuseReaction.name, null])("spends nothing when the player answers %s", async reaction => {
		const consume = vi.spyOn(Materials, "consumeMaterials");
		const [answer] = await answerOffer(reaction);
		expect(answer).toBeInstanceOf(CommandReportReinforceSailRefusePacketRes);
		expect(consume).not.toHaveBeenCalled();
	});

	it("spends nothing when the boat arrived during the offer", async () => {
		const consume = vi.spyOn(Materials, "consumeMaterials");
		const [answer] = await answerOffer(ReactionCollectorAcceptReaction.name, sailingPlayer({ startTravelDate: new Date(NOW - 9 * MINUTE) }));
		expect(answer).toBeInstanceOf(CommandReportReinforceSailUnavailablePacketRes);
		expect(consume).not.toHaveBeenCalled();
	});

	it("does not move the boat when the materials are gone", async () => {
		vi.spyOn(Materials, "consumeMaterials").mockResolvedValue(false);
		const travel = vi.spyOn(TravelTime, "timeTravelMilliseconds");
		const [answer] = await answerOffer(ReactionCollectorAcceptReaction.name);
		expect(answer).toBeInstanceOf(CommandReportReinforceSailUnavailablePacketRes);
		expect(travel).not.toHaveBeenCalled();
	});
});
