import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

const doubles = vi.hoisted(() => ({
	logBigEvent: vi.fn().mockResolvedValue(undefined),
	collectors: [] as {
		reactionCollector: unknown;
		collectorOptions: { allowedPlayerKeycloakIds: string[] };
		endCallback: (collector: unknown, response: unknown[]) => Promise<void>;
		block: ReturnType<typeof vi.fn>;
	}[]
}));

vi.mock("../../../src/app", () => ({
	crowniclesInstance: { logsDatabase: { logBigEvent: doubles.logBigEvent } }
}));

vi.mock("../../../src/core/missions/MissionsController", () => ({
	MissionsController: { update: vi.fn().mockResolvedValue(undefined) }
}));

vi.mock("../../../src/core/report/ReportDestinationService", () => ({ chooseDestination: vi.fn().mockResolvedValue(undefined) }));

vi.mock("../../../src/core/report/ReportBigEventFightService", () => ({ startBigEventFight: vi.fn().mockResolvedValue(undefined) }));

// Outcome requirements are covered by PossibilityOutcome.test.ts: here every outcome is valid
vi.mock("../../../src/data/events/PossibilityOutcome", async importOriginal => ({
	applyPossibilityOutcome: vi.fn().mockResolvedValue({
		newMapLink: null, scoreAfterFight: 0
	}),
	getIntroVariantAfterOutcome: (await importOriginal<typeof import("../../../src/data/events/PossibilityOutcome")>()).getIntroVariantAfterOutcome,
	getValidOutcomesForPlayer: vi.fn((outcomes: object) => Promise.resolve(Object.entries(outcomes)))
}));

vi.mock("../../../src/data/events/OutcomePetRequirements", () => ({ getAvailablePetEntity: vi.fn().mockResolvedValue(null) }));

vi.mock("../../../src/core/death/RepairBill", () => ({ rememberWornEquipmentBillUnderLock: vi.fn().mockResolvedValue(undefined) }));

vi.mock("../../../src/data/events/PossibilityOutcomeCondition", () => ({ verifyPossibilityOutcomeCondition: vi.fn().mockResolvedValue(true) }));

vi.mock("../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: vi.fn()
}));

vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		readonly block = vi.fn().mockReturnThis();

		constructor(
			public reactionCollector: unknown,
			_context: unknown,
			public collectorOptions: { allowedPlayerKeycloakIds: string[] },
			public endCallback: (collector: unknown, response: unknown[]) => Promise<void>
		) {
			doubles.collectors.push(this);
		}

		build(): { collector: true } {
			return { collector: true };
		}
	}
}));

import {
	completeMissionsBigEvent, doRandomBigEvent
} from "../../../src/core/report/ReportBigEventService";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	BigEvent, BigEventDataController
} from "../../../src/data/BigEvent";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import { chooseDestination } from "../../../src/core/report/ReportDestinationService";
import { startBigEventFight } from "../../../src/core/report/ReportBigEventFightService";
import { applyPossibilityOutcome, getValidOutcomesForPlayer } from "../../../src/data/events/PossibilityOutcome";
import { getAvailablePetEntity } from "../../../src/data/events/OutcomePetRequirements";
import { InsufficientOutcomeMaterialsError } from "../../../src/data/events/OutcomeMaterials";
import PetEntity from "../../../src/core/database/game/models/PetEntity";
import { Guild } from "../../../src/core/database/game/models/Guild";
import { PetFood } from "../../../../Lib/src/types/PetFood";
import { verifyPossibilityOutcomeCondition } from "../../../src/data/events/PossibilityOutcomeCondition";
import {
	LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { Maps } from "../../../src/core/maps/Maps";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { PacketUtils } from "../../../src/core/utils/PacketUtils";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { ReportConstants } from "../../../../Lib/src/constants/ReportConstants";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CommandReportBigEventResultRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorBigEvent } from "../../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { MapLink } from "../../../src/data/MapLink";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { asPlayer } from "../ModelStubs";
import {
	ALTERATION_SLOTS, AlterationConstants
} from "../../../../Lib/src/constants/AlterationConstants";
import { EventTraces } from "../../../src/data/events/EventTraces";
import { Effect } from "../../../../Lib/src/types/Effect";
import { AffectionEffects } from "../../../../Lib/src/types/AlterationTypes";
import { rememberWornEquipmentBillUnderLock } from "../../../src/core/death/RepairBill";

const context = { keycloakId: "explorer" } as PacketContext;
const MINUTE = 60_000;

interface ExplorerRow {
	id: number;
	petId?: number;
	guildId?: number;
	keycloakId: string;
	mapLinkId: number;
	nextEvent: number | null;
	pendingTimeGain?: string | null;
	getCurrentTripDuration: () => number;
	getDestinationId: () => number;
	save: ReturnType<typeof vi.fn>;
	killIfNeeded: ReturnType<typeof vi.fn>;
	runWithTokenCapReference: ReturnType<typeof vi.fn>;
	getAffection: () => Effect | null;
	getAffectionEffects: () => AffectionEffects | null;
}

function explorerRow(overrides: Partial<ExplorerRow> = {}): ExplorerRow {
	return {
		id: 9,
		keycloakId: "explorer",
		mapLinkId: firstMapLink().id,
		nextEvent: null,
		getCurrentTripDuration: () => 7,
		getDestinationId: () => 33,
		save: vi.fn().mockResolvedValue(undefined),
		killIfNeeded: vi.fn().mockResolvedValue(false),
		runWithTokenCapReference: vi.fn((body: () => Promise<unknown>) => body()),
		getAffection: () => null,
		getAffectionEffects(this: ExplorerRow): AffectionEffects | null {
			return this.getAffection()?.effects ?? null;
		},
		...overrides
	};
}

function firstMapLink(): MapLink {
	const mapLink = MapLinkDataController.instance.getById(1);
	if (!mapLink) {
		throw new Error("Missing map link 1");
	}
	return mapLink;
}

type OutcomeDouble = {
	condition?: object; tags?: string[]; forceLeaveCity?: boolean; forceStayInCity?: boolean; fight?: { monster: string; level: number };
	introVariant?: string; removeIntroVariant?: boolean; requirements?: object; timeGain?: number;
};

function bigEvent(id: number, possibilities: Record<string, { outcomes: Record<string, OutcomeDouble>; tags?: string[] }>, tags?: string[]): BigEvent {
	return {
		id,
		tags,
		getPossibilities: () => Promise.resolve(Object.entries(possibilities)),
		getIntroVariant: () => Promise.resolve(undefined),
		getTraces: () => Promise.resolve(EventTraces.NONE)
	} as unknown as BigEvent; // Only the fields read by the report, the data class needs a resource file
}

let row: ExplorerRow;
let lockedRow: ExplorerRow;

async function startBigEvent(event: BigEvent, forceSpecificEvent?: number): Promise<CrowniclesPacket[]> {
	vi.spyOn(BigEventDataController.instance, "getRandomEvent").mockResolvedValue(event);
	const response: CrowniclesPacket[] = [];
	await doRandomBigEvent(context, response, asPlayer(row), forceSpecificEvent);
	return response;
}

async function choose(reactionName: string | null): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await doubles.collectors[doubles.collectors.length - 1].endCallback({
		getFirstReaction: () => (reactionName === null ? null : { reaction: { data: { name: reactionName } } })
	}, response);
	return response;
}

beforeEach(() => {
	doubles.collectors.length = 0;
	row = explorerRow();
	lockedRow = explorerRow({ nextEvent: 12 });
	vi.spyOn(TravelTime, "getTravelDataSimplified").mockReturnValue({ playerTravelledTime: 30 * MINUTE } as ReturnType<typeof TravelTime.getTravelDataSimplified>);
	vi.spyOn(Maps, "stopTravel").mockResolvedValue(undefined);
	vi.spyOn(Players, "getOrRegister").mockImplementation(() => Promise.resolve(asPlayer(row)));
	vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({} as PlayerMissionsInfo);
	vi.spyOn(BlockingUtils, "unblockPlayer").mockReturnValue(undefined);
	vi.spyOn(PacketUtils, "pushInternalError").mockReturnValue(undefined);
	vi.mocked(withLockedEntities).mockImplementation((_keys, body) => body([lockedRow] as never));
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.mocked(getAvailablePetEntity).mockReset().mockResolvedValue(null);
	vi.mocked(MissionsController.update).mockClear();
	vi.mocked(chooseDestination).mockReset().mockResolvedValue(undefined);
	vi.mocked(applyPossibilityOutcome).mockReset().mockResolvedValue({
		newMapLink: null, scoreAfterFight: 0
	});
	vi.mocked(rememberWornEquipmentBillUnderLock).mockClear();
	vi.mocked(verifyPossibilityOutcomeCondition).mockReset().mockResolvedValue(true);
	vi.mocked(getValidOutcomesForPlayer).mockImplementation((outcomes: object) => Promise.resolve(Object.entries(outcomes)));
	vi.mocked(withLockedEntities).mockReset();
	vi.mocked(startBigEventFight).mockClear();
	doubles.logBigEvent.mockClear();
});

describe("completeMissionsBigEvent", () => {
	it("should count the trip and the place reached for the travel missions", async () => {
		const response: CrowniclesPacket[] = [];
		const endMap = firstMapLink().endMap;

		await completeMissionsBigEvent(asPlayer(row), response);

		expect(vi.mocked(MissionsController.update).mock.calls).toEqual([
			[row, response, {
				missionId: "travelHours", params: { travelTime: 7 }
			}],
			[row, response, {
				missionId: "goToPlace", params: { mapId: endMap }
			}],
			[row, response, {
				missionId: "exploreDifferentPlaces", params: { placeId: endMap }
			}],
			[row, response, {
				missionId: "fromPlaceToPlace", params: { mapId: endMap }
			}]
		]);
	});
});

describe("doRandomBigEvent", () => {
	const event = bigEvent(5, {
		north: { outcomes: { 1: {} } },
		end: { outcomes: { 1: {} } }
	});

	it("should offer the possibilities of a random event of the destination to the player only, blocking it", async () => {
		const response = await startBigEvent(event);

		expect(BigEventDataController.instance.getRandomEvent).toHaveBeenCalledWith(33, row);
		expect(Maps.stopTravel).toHaveBeenCalledWith(row);
		expect(response[response.length - 1]).toEqual({ collector: true });
		const [collector] = doubles.collectors;
		expect(collector.reactionCollector).toEqual(new ReactionCollectorBigEvent(5, [{ name: "north" }, { name: "end" }]));
		expect(collector.collectorOptions).toEqual({ allowedPlayerKeycloakIds: ["explorer"] });
		expect(collector.block).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);
	});

	it("should show the intro variant left by the outcome the player got the last time", async () => {
		const guardEvent = bigEvent(20, { skip: { outcomes: { 3: {} } } });
		vi.spyOn(guardEvent, "getTraces").mockResolvedValue(new EventTraces("newRecruit"));

		await startBigEvent(guardEvent);

		expect(guardEvent.getTraces).toHaveBeenCalledWith(row);
		expect(doubles.collectors[0].reactionCollector).toEqual(new ReactionCollectorBigEvent(20, [{ name: "skip" }], "newRecruit"));
	});

	it.each([
		["none", null],
		...Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION).map((affection): [string, Effect] => [affection.id, affection])
	])("should mask the choices only during an affection that masks them (%s)", async (_id, affection) => {
		row.getAffection = (): Effect | null => affection;

		await startBigEvent(event);

		const collector = doubles.collectors[0].reactionCollector;
		expect(collector).toBeInstanceOf(ReactionCollectorBigEvent);
		const data = (collector as ReactionCollectorBigEvent).creationPacket("test", Date.now()).data.data;
		expect(Boolean(data.choicesMasked)).toBe(affection?.effects.masksChoices === true);
		expect(Boolean(data.warnings?.randomChoice)).toBe(Boolean(affection?.effects.randomBigEventChoiceChance));
		expect(Boolean(data.warnings?.randomDestination)).toBe(Boolean(affection?.effects.randomDestination));
		expect(data.warnings?.fight).toBeUndefined();
	});

	it("warns about fleeing only if a fight can actually be drawn", async () => {
		row.getAffection = () => Effect.SCARED;
		Object.assign(row, { getAffectionInheritance: () => [] });
		const encounter = bigEvent(5, {
			north: { outcomes: { 1: { fight: { monster: "bandit", level: 10 }, condition: {} } } },
			end: { outcomes: { 0: {} } }
		});
		vi.mocked(verifyPossibilityOutcomeCondition).mockResolvedValueOnce(false);
		await startBigEvent(encounter);
		await startBigEvent(encounter);
		const warnings = doubles.collectors.map(({ reactionCollector }) =>
			(reactionCollector as ReactionCollectorBigEvent).creationPacket("test", Date.now()).data.data.warnings);
		expect(warnings).toEqual([undefined, { fleesFight: true }]);
	});

	it("should report a destination without big event and leave the player travelling", async () => {
		vi.spyOn(BigEventDataController.instance, "getRandomEvent").mockResolvedValue(null);
		const response: CrowniclesPacket[] = [];

		await doRandomBigEvent(context, response, asPlayer(row));

		expect(PacketUtils.pushInternalError).toHaveBeenCalledWith(response, "No big event available on map 33", { context: { keycloakId: "explorer" } });
		expect(Maps.stopTravel).not.toHaveBeenCalled();
		expect(doubles.collectors).toHaveLength(0);
	});

	it("should report a forced event that does not exist and leave the player travelling", async () => {
		const response: CrowniclesPacket[] = [];

		await doRandomBigEvent(context, response, asPlayer(row), 99999);

		expect(PacketUtils.pushInternalError).toHaveBeenCalledWith(response, "No big event with id 99999", { context: { keycloakId: "explorer" } });
		expect(Maps.stopTravel).not.toHaveBeenCalled();
		expect(doubles.collectors).toHaveLength(0);
	});

	it("should play the event planned for the player, or the forced one, instead of a random one", async () => {
		const planned = BigEventDataController.instance.getById(1);
		row.nextEvent = 1;

		await startBigEvent(event);
		expect(doubles.collectors[0].reactionCollector).toMatchObject({ eventId: planned?.id });

		row.nextEvent = null;
		await startBigEvent(event, 1);
		expect(doubles.collectors[1].reactionCollector).toMatchObject({ eventId: 1 });
		expect(BigEventDataController.instance.getRandomEvent).not.toHaveBeenCalled();
	});

	it("should pick a random event when the forced event is 0", async () => {
		await startBigEvent(event, 0);

		expect(BigEventDataController.instance.getRandomEvent).toHaveBeenCalled();
	});

	describe("outcome", () => {
		const timeOf = (): number => vi.mocked(applyPossibilityOutcome).mock.calls[0][0].time;

		it("should lock the pet with the player and pass it on when the outcome changes its love points", async () => {
			const petEvent = bigEvent(5, {
				north: { outcomes: { a: { petLove: 3 } } },
				end: { outcomes: { 1: {} } }
			});
			const lockedPet = Object.assign(Object.create(PetEntity.prototype) as PetEntity, { id: 7 });
			lockedRow.petId = lockedPet.id;
			vi.mocked(getAvailablePetEntity).mockResolvedValue({ id: 7 } as PetEntity);
			vi.mocked(withLockedEntities).mockImplementation((_keys, body) => body([lockedRow, {}, lockedPet] as never));
			await startBigEvent(petEvent);

			const response = await choose("north");

			expect(getAvailablePetEntity).toHaveBeenCalledWith(row);
			expect(withLockedEntities).toHaveBeenCalledWith(
				[Player.lockKey(row.id), PlayerMissionsInfo.lockKey(row.id), PetEntity.lockKey(7)],
				expect.any(Function)
			);
			expect(applyPossibilityOutcome).toHaveBeenCalledWith(expect.objectContaining({ pet: lockedPet }), lockedRow, context, response);
		});

		it("does not reward a pet transferred between the draw and the lock", async () => {
			vi.spyOn(CrowniclesLogger, "warn").mockReturnValue(undefined);
			vi.spyOn(Players, "getById").mockResolvedValue(asPlayer(lockedRow));
			lockedRow.petId = 8;
			vi.mocked(getAvailablePetEntity).mockResolvedValue({ id: 7 } as PetEntity);
			vi.mocked(withLockedEntities).mockImplementation((_keys, body) => body([lockedRow, {}, Object.assign(Object.create(PetEntity.prototype) as PetEntity, { id: 7 })] as never));
			await startBigEvent(bigEvent(5, { north: { outcomes: { a: { petLove: 3 } } } }));
			await choose("north");
			expect(applyPossibilityOutcome).not.toHaveBeenCalled();
			expect(rememberWornEquipmentBillUnderLock).not.toHaveBeenCalled();
			expect(chooseDestination).toHaveBeenCalledOnce();
		});

		describe("food for the guild", () => {
			const foodEvent = bigEvent(19, {
				butch: { outcomes: { 2: { giveFood: {
					type: PetFood.MEAT, quantity: 2
				} } } }
			});
			const lockedGuild = Object.assign(Object.create(Guild.prototype) as Guild, { id: 4 });

			it("should lock the guild with the player and pass it on when the outcome gives food", async () => {
				row.guildId = 4;
				lockedRow.guildId = 4;
				vi.mocked(withLockedEntities).mockImplementation((_keys, body) => body([lockedRow, {}, lockedGuild] as never));
				await startBigEvent(foodEvent);
				await choose("butch");

				expect(withLockedEntities).toHaveBeenCalledWith(
					[Player.lockKey(row.id), PlayerMissionsInfo.lockKey(row.id), Guild.lockKey(4)],
					expect.any(Function)
				);
				expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0]).toMatchObject({
					guild: lockedGuild, pet: null
				});
			});

			it("should play the outcome without the guild the player left between the draw and the lock", async () => {
				row.guildId = 4;
				lockedRow.guildId = 5;
				vi.mocked(withLockedEntities).mockImplementation((_keys, body) => body([lockedRow, {}, lockedGuild] as never));
				await startBigEvent(foodEvent);
				await choose("butch");

				expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0].guild).toBeNull();
			});

			it("should not lock the guild when the outcome gives no food", async () => {
				row.guildId = 4;
				await startBigEvent(bigEvent(5, { north: { outcomes: { a: {} } } }));
				await choose("north");

				expect(withLockedEntities).toHaveBeenCalledWith(
					[Player.lockKey(row.id), PlayerMissionsInfo.lockKey(row.id)],
					expect.any(Function)
				);
			});
		});

		it("should log the intro variant the outcome leaves with it, for the next time the player gets the event", async () => {
			await startBigEvent(bigEvent(20, {
				skip: { outcomes: { 3: { introVariant: "newRecruit" } } },
				end: { outcomes: { 0: {} } }
			}));

			await choose("skip");

			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 20, "skip", {
				id: "3", introVariant: "newRecruit"
			});
		});

		it("should keep the intro variant this occurrence shows until an outcome removes it", async () => {
			const guardEvent = bigEvent(20, { skip: { outcomes: { 0: {} } }, end: { outcomes: { 0: {} } } });
			vi.spyOn(guardEvent, "getTraces").mockResolvedValue(new EventTraces("newRecruit"));
			await startBigEvent(guardEvent);

			await choose("skip");

			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 20, "skip", {
				id: "0", introVariant: "newRecruit"
			});
		});

		it("should drop the intro variant this occurrence shows when the outcome removes it", async () => {
			const guardEvent = bigEvent(20, {
				skip: { outcomes: { 5: { requirements: { introVariant: "newRecruit" }, removeIntroVariant: true } } },
				end: { outcomes: { 0: {} } }
			});
			vi.spyOn(guardEvent, "getTraces").mockResolvedValue(new EventTraces("newRecruit"));
			await startBigEvent(guardEvent);

			await choose("skip");

			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 20, "skip", {
				id: "5", introVariant: undefined
			});
		});

		it("should draw the outcome among those allowed by the traces the player carries for this occurrence", async () => {
			const outcomes = { 0: {}, 4: { requirements: { traces: [{ eventId: 28, introVariant: "amulet" }] } } };
			const readerEvent = bigEvent(43, { end: { outcomes } });
			const traces = new EventTraces(undefined, new Map([[28, "amulet"]]));
			vi.spyOn(readerEvent, "getTraces").mockResolvedValue(traces);
			await startBigEvent(readerEvent);

			await choose(null);

			expect(readerEvent.getTraces).toHaveBeenCalledWith(row);
			expect(getValidOutcomesForPlayer).toHaveBeenCalledWith(outcomes, row, traces);
			expect(getValidOutcomesForPlayer).toHaveBeenLastCalledWith(expect.any(Object), lockedRow, traces);
		});

		it("should remember the bill of the equipment worn under the lock, before the outcome changes it", async () => {
			await startBigEvent(event);

			await choose("north");

			expect(rememberWornEquipmentBillUnderLock).toHaveBeenCalledOnce();
			expect(rememberWornEquipmentBillUnderLock).toHaveBeenCalledWith(lockedRow);
			expect(vi.mocked(rememberWornEquipmentBillUnderLock).mock.invocationCallOrder[0])
				.toBeLessThan(vi.mocked(lockedRow.save).mock.invocationCallOrder[0]);
			expect(vi.mocked(lockedRow.save).mock.invocationCallOrder[0])
				.toBeLessThan(vi.mocked(applyPossibilityOutcome).mock.invocationCallOrder[0]);
		});

		it("should not offer a possibility whose outcomes the player cannot get, such as the paid ones while their money is frozen", async () => {
			vi.mocked(getValidOutcomesForPlayer).mockImplementation(outcomes => Promise.resolve(
				Object.entries(outcomes).filter(([, outcome]) => !outcome.tags?.includes("moneyUsage"))
			));
			await startBigEvent(bigEvent(38, {
				buyExpensive: { outcomes: { 0: { tags: ["moneyUsage"] } } },
				buyCheap: { outcomes: { 0: { tags: ["moneyUsage"] }, 6: {} } },
				end: { outcomes: { 0: {} } }
			}));

			expect(doubles.collectors[0].reactionCollector).toEqual(new ReactionCollectorBigEvent(38, [{ name: "buyCheap" }, { name: "end" }]));
		});

		it("should play the end possibility, as without an answer, when the chosen one has no outcome left once the player chose", async () => {
			const warn = vi.spyOn(CrowniclesLogger, "warn").mockReturnValue(undefined);
			const tollEvent = bigEvent(85, {
				payToll: { outcomes: { 4: { requirements: { money: { max: 5000 } } } } },
				end: { outcomes: { 0: {} } }
			});
			await startBigEvent(tollEvent);
			expect(doubles.collectors[0].reactionCollector).toEqual(new ReactionCollectorBigEvent(85, [{ name: "payToll" }, { name: "end" }]));

			// A guildmate's daily credits money while the player is choosing: the poor player's outcome is out of reach
			vi.mocked(getValidOutcomesForPlayer).mockImplementation(outcomes => Promise.resolve(
				Object.entries(outcomes).filter(([, outcome]) => !outcome.requirements)
			));
			const response = await choose("payToll");

			expect(applyPossibilityOutcome).toHaveBeenCalledWith(expect.objectContaining({
				possibilityName: "end", outcome: ["0", {}]
			}), lockedRow, context, response);
			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 85, "end", { id: "0" });
			expect(warn).toHaveBeenCalledOnce();
			expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);
		});

		it("should fail loudly rather than draw in an empty list when nothing is left to play", async () => {
			vi.spyOn(CrowniclesLogger, "warn").mockReturnValue(undefined);
			const loseEveryOutcomeOnceShown = (): void => {
				vi.mocked(getValidOutcomesForPlayer).mockImplementation(outcomes => Promise.resolve(
					Object.entries(outcomes).filter(([, outcome]) => !outcome.requirements)
				));
			};
			const poorOnly = { requirements: { money: { max: 5000 } } };

			// Without an end possibility to fall back to
			await startBigEvent(bigEvent(85, { payToll: { outcomes: { 4: poorOnly } } }));
			loseEveryOutcomeOnceShown();
			await expect(choose("payToll")).rejects.toThrow("The possibility payToll has no outcome for the player 9");

			// With an end possibility that lost its outcomes too, which the data of the events forbids
			vi.mocked(getValidOutcomesForPlayer).mockImplementation((outcomes: object) => Promise.resolve(Object.entries(outcomes)));
			await startBigEvent(bigEvent(85, { end: { outcomes: { 1: poorOnly } } }));
			loseEveryOutcomeOnceShown();
			await expect(choose(null)).rejects.toThrow("The possibility end has no outcome for the player 9");
			expect(applyPossibilityOutcome).not.toHaveBeenCalled();
		});

		it("should fail loudly when the player answers with a possibility the event does not offer him", async () => {
			await startBigEvent(bigEvent(5, { north: { outcomes: { a: {} } } }));

			await expect(choose("south")).rejects.toThrow("The big event 5 has no possibility south for the player");
			expect(applyPossibilityOutcome).not.toHaveBeenCalled();
		});

		it("should never leave or remove the trace of another event", async () => {
			const readerEvent = bigEvent(43, { end: { outcomes: { 4: { requirements: { traces: [{ eventId: 28, introVariant: "amulet" }] } } } } });
			vi.spyOn(readerEvent, "getTraces").mockResolvedValue(new EventTraces(undefined, new Map([[28, "amulet"]])));
			await startBigEvent(readerEvent);

			await choose(null);

			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 43, "end", {
				id: "4", introVariant: undefined
			});
		});

		it("should apply a random valid outcome of the chosen possibility under the player and missions lock", async () => {
			const tagged = bigEvent(5, {
				north: {
					outcomes: {
						a: { tags: ["outcomeTag"] }, b: { condition: { level: 1 } }
					},
					tags: ["possibilityTag"]
				},
				end: { outcomes: { 1: {} } }
			}, ["eventTag"]);
			vi.mocked(verifyPossibilityOutcomeCondition).mockResolvedValue(false);
			const pick = vi.spyOn(RandomUtils.crowniclesRandom, "pick");
			await startBigEvent(tagged);

			const response = await choose("north");

			expect(verifyPossibilityOutcomeCondition).toHaveBeenCalledWith({ level: 1 }, row);
			expect(pick).toHaveBeenCalledWith([["a", { tags: ["outcomeTag"] }]]);
			expect(PlayerMissionsInfos.getOfPlayer).toHaveBeenCalledWith(row.id);
			expect(withLockedEntities).toHaveBeenCalledWith([Player.lockKey(row.id), PlayerMissionsInfo.lockKey(row.id)], expect.any(Function));
			expect(lockedRow.runWithTokenCapReference).toHaveBeenCalledOnce();
			expect(lockedRow.nextEvent).toBeNull();
			expect(lockedRow.save).toHaveBeenCalledTimes(2);
			expect(applyPossibilityOutcome).toHaveBeenCalledWith({
				eventId: 5, possibilityName: "north", outcome: ["a", { tags: ["outcomeTag"] }], time: 30, pet: null, guild: null
			}, lockedRow, context, response);
			expect(getAvailablePetEntity).not.toHaveBeenCalled();
			expect(lockedRow.killIfNeeded).toHaveBeenCalledWith(response, NumberChangeReason.BIG_EVENT);
			expect(chooseDestination).toHaveBeenCalledWith(context, lockedRow, null, response, {
				mainPacket: false, allowStayInCity: true, forceStayInCity: false
			});
			const tags = ["outcomeTag", "possibilityTag", "eventTag"];
			expect(vi.mocked(MissionsController.update).mock.calls.slice(-4)).toEqual([
				[lockedRow, response, { missionId: "doReports" }],
				...tags.map(tag => [lockedRow, response, {
					missionId: tag, params: { tags }
				}])
			]);
			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 5, "north", { id: "a" });
			expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);
		});

		it("should let the drunkenness of the player draw another possibility, and tell it", async () => {
			row.getAffection = (): Effect => Effect.DRUNK;
			const drunkEvent = bigEvent(5, {
				north: { outcomes: { 1: {} } },
				south: { outcomes: { 2: {} } }
			});
			vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);
			await startBigEvent(drunkEvent);

			await choose("north");

			expect(RandomUtils.crowniclesRandom.bool).toHaveBeenCalledWith(AlterationConstants.DRUNK_RANDOM_CHOICE_CHANCE);
			expect(applyPossibilityOutcome).toHaveBeenCalledWith(expect.objectContaining({
				possibilityName: "south",
				randomChoiceAffectionId: Effect.DRUNK.id
			}), lockedRow, context, expect.any(Array));
		});

		it("should keep the choice of a drunk player when the drunkenness spares it", async () => {
			row.getAffection = (): Effect => Effect.DRUNK;
			vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
			await startBigEvent(bigEvent(5, {
				north: { outcomes: { 1: {} } },
				south: { outcomes: { 2: {} } }
			}));

			await choose("north");

			expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0]).toMatchObject({ possibilityName: "north" });
			expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0].randomChoiceAffectionId).toBeUndefined();
		});

		it("should not let the drunkenness choose for a player who did not answer", async () => {
			row.getAffection = (): Effect => Effect.DRUNK;
			const bool = vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);
			await startBigEvent(event);

			await choose(null);

			expect(bool).not.toHaveBeenCalled();
			expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0].possibilityName).toBe("end");
		});

		it("should play the end possibility when the player does not choose", async () => {
			await startBigEvent(event);

			await choose(null);

			expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0].possibilityName).toBe("end");
			// Without any tag, the report only counts for the reports mission
			expect(vi.mocked(MissionsController.update).mock.calls.slice(4).map(call => call[2].missionId)).toEqual(["doReports"]);
		});

		it("should cap the time travelled taken into account", async () => {
			vi.mocked(TravelTime.getTravelDataSimplified).mockReturnValue({ playerTravelledTime: (ReportConstants.TIME_LIMIT + 50) * MINUTE } as ReturnType<typeof TravelTime.getTravelDataSimplified>);
			await startBigEvent(event);

			await choose("north");

			expect(timeOf()).toBe(ReportConstants.TIME_LIMIT);
		});

		it("should honor the city constraints of the outcome", async () => {
			await startBigEvent(bigEvent(5, { north: { outcomes: { 1: {
				forceLeaveCity: true, forceStayInCity: true
			} } } }));

			await choose("north");

			expect(chooseDestination).toHaveBeenCalledWith(context, lockedRow, null, expect.any(Array), {
				mainPacket: false, allowStayInCity: false, forceStayInCity: true
			});
		});

		it("should keep the time gain of the outcome for the trip it just started, and only then", async () => {
			const gaining = bigEvent(5, { north: { outcomes: { 1: { timeGain: 60 } } } });
			vi.spyOn(Maps, "isTravelling").mockReturnValue(true);
			const isArrived = vi.spyOn(Maps, "isArrived").mockReturnValue(false);
			await startBigEvent(gaining);
			await choose("north");
			expect(lockedRow.pendingTimeGain).toBe("5.north.1");

			// Without a trip started (destination menu), the player is still at the end of the previous one
			lockedRow = explorerRow();
			isArrived.mockReturnValue(true);
			await startBigEvent(gaining);
			await choose("north");
			expect(lockedRow.pendingTimeGain).toBeUndefined();
		});

		it("should not choose a destination for a dead player, unless the outcome teleports it", async () => {
			lockedRow.killIfNeeded.mockResolvedValue(true);
			await startBigEvent(event);
			await choose("north");
			expect(chooseDestination).not.toHaveBeenCalled();

			const teleport = { id: 4 } as MapLink;
			vi.mocked(applyPossibilityOutcome).mockResolvedValue({
				newMapLink: teleport, scoreAfterFight: 0
			});
			await choose("north");
			expect(chooseDestination).toHaveBeenCalledWith(context, lockedRow, teleport, expect.any(Array), expect.anything());
		});

		it("should start the fight of the outcome after the lock and choose the destination only once it is over", async () => {
			const fight = { monster: "bandit", level: 40 };
			const freshRow = asPlayer(explorerRow());
			vi.spyOn(Players, "getById").mockResolvedValue(freshRow);
			await startBigEvent(bigEvent(5, { north: { outcomes: { 1: { fight, forceLeaveCity: true } } } }));

			vi.mocked(applyPossibilityOutcome).mockResolvedValue({
				newMapLink: null, scoreAfterFight: 230
			});

			const response = await choose("north");

			expect(chooseDestination).not.toHaveBeenCalled();
			expect(lockedRow.save).toHaveBeenCalledTimes(2);
			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", 5, "north", { id: "1" });
			expect(startBigEventFight).toHaveBeenCalledWith(freshRow, {
				eventId: 5,
				possibilityId: "north",
				outcomeId: "1",
				fight,
				destination: { newMapLink: null, allowStayInCity: false, forceStayInCity: false },
				eventStartDate: expect.any(Date),
				score: 230
			}, context, response);
			expect(vi.mocked(startBigEventFight).mock.invocationCallOrder[0])
				.toBeLessThan(vi.mocked(BlockingUtils.unblockPlayer).mock.invocationCallOrder[0]);
		});

		it("should not start the fight of a player the outcome killed", async () => {
			lockedRow.killIfNeeded.mockResolvedValue(true);
			await startBigEvent(bigEvent(5, { north: { outcomes: { 1: { fight: { monster: "bandit", level: 40 } } } } }));

			await choose("north");

			expect(startBigEventFight).not.toHaveBeenCalled();
		});

		it("should only acknowledge the end of the very first report", async () => {
			await startBigEvent(bigEvent(ReportConstants.FIRST_BIG_EVENT_ID, { end: { outcomes: { 1: {} } } }));

			const response = await choose(ReportConstants.END_POSSIBILITY_ID);

			expect(response).toEqual([expect.any(CommandReportBigEventResultRes)]);
			expect(response[0]).toMatchObject({
				...ReportConstants.EMPTY_BIG_EVENT_RESULT,
				eventId: ReportConstants.FIRST_BIG_EVENT_ID,
				possibilityId: ReportConstants.END_POSSIBILITY_ID
			});
			expect(doubles.logBigEvent).toHaveBeenCalledWith("explorer", ReportConstants.FIRST_BIG_EVENT_ID, ReportConstants.END_POSSIBILITY_ID, { id: "0" });
			expect(withLockedEntities).not.toHaveBeenCalled();
			expect(applyPossibilityOutcome).not.toHaveBeenCalled();
			expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);
		});

		it("should play the other choices of the first report", async () => {
			await startBigEvent(bigEvent(ReportConstants.FIRST_BIG_EVENT_ID, { north: { outcomes: { 1: {} } } }));

			await choose("north");

			expect(applyPossibilityOutcome).toHaveBeenCalled();
		});

		it("should play the end of any other event", async () => {
			await startBigEvent(event);

			await choose(ReportConstants.END_POSSIBILITY_ID);

			expect(vi.mocked(applyPossibilityOutcome).mock.calls[0][0].possibilityName).toBe(ReportConstants.END_POSSIBILITY_ID);
		});

		it("offers a destination without logging a reward when the payment disappears under lock", async () => {
			const fallback = asPlayer(explorerRow());
			vi.spyOn(CrowniclesLogger, "warn").mockReturnValue(undefined);
			vi.spyOn(Players, "getById").mockResolvedValue(fallback);
			vi.mocked(applyPossibilityOutcome).mockRejectedValueOnce(new InsufficientOutcomeMaterialsError());
			await startBigEvent(event);

			const response = await choose("north");

			expect(doubles.logBigEvent).not.toHaveBeenCalled();
			expect(chooseDestination).toHaveBeenCalledWith(context, fallback, null, response, { mainPacket: false });
			expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);
		});

		it("should move the player on when its row vanished, even if that fails too", async () => {
			const fallback = asPlayer(explorerRow());
			const warn = vi.spyOn(CrowniclesLogger, "warn").mockReturnValue(undefined);
			vi.spyOn(Players, "getById").mockResolvedValue(fallback);
			vi.mocked(withLockedEntities).mockRejectedValue(new LockedRowNotFoundError("players", row.id));
			await startBigEvent(event);

			const response = await choose("north");

			expect(chooseDestination).toHaveBeenCalledWith(context, fallback, null, response, { mainPacket: false });
			expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith("explorer", BlockingConstants.REASONS.REPORT);

			vi.mocked(chooseDestination).mockRejectedValue(new Error("no destination"));
			await expect(choose("north")).resolves.toEqual([]);
			expect(warn).toHaveBeenLastCalledWith(`doPossibility: fallback chooseDestination failed for player ${row.id}: no destination`);
		});

		it("should not swallow an unexpected error", async () => {
			vi.mocked(withLockedEntities).mockRejectedValue(new Error("database down"));
			await startBigEvent(event);

			await expect(choose("north")).rejects.toThrow("database down");
			expect(BlockingUtils.unblockPlayer).not.toHaveBeenCalled();
		});
	});
});
