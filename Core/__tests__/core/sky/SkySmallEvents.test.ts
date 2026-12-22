import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs as space } from "../../../src/core/smallEvents/space";
import { smallEventFuncs as crater } from "../../../src/core/smallEvents/crater";
import { smallEventFuncs as findPet } from "../../../src/core/smallEvents/findPet";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import { Materials } from "../../../src/core/database/game/models/Material";
import * as materialLoot from "../../../src/core/utils/MaterialLootUtils";
import { PlayerBadgesManager } from "../../../src/core/database/game/models/PlayerBadges";
import { PetEntities } from "../../../src/core/database/game/models/PetEntity";
import { Maps } from "../../../src/core/maps/Maps";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { SmallEventSpacePacket } from "../../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { SmallEventCraterPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventCraterPacket";
import { SmallEventFindPetPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import {
	AURORA_BANDS, SKY_EVENT_TYPES, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import { QuestConstants } from "../../../../Lib/src/constants/QuestConstants";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import {
	createTestPlayer, packetOf, packetsOf, runSmallEvent, TEST_NOW, useSmallEventHarness
} from "../smallEvents/SmallEventHarness";
import {
	mockSkyMemory, SkyMemory
} from "./SkyMemory";

vi.mock("../../../../Lib/src/logs/CrowniclesLogger", () => ({
	CrowniclesLogger: {
		error: vi.fn(), errorWithObj: vi.fn(), warn: vi.fn()
	}
}));

const asteroid = {
	name: "Velorine", distanceLunar: 3.2, diameterMeters: 30, hazardous: false, closeApproach: TEST_NOW.getTime()
};

describe("sky small events", () => {
	useSmallEventHarness();

	let memory: SkyMemory;
	let missions: ReturnType<typeof vi.spyOn>;

	// A road of the main continent, and the fireball fallen on it
	const road = (): { id: number; startMap: number; endMap: number } => MapLinkDataController.instance.getLinksOfMainContinent()[0];
	const addFireball = (impactEnergy = 0.1): void => {
		memory.add(SKY_EVENT_TYPES.FIREBALL, {
			startMapId: road().endMap, endMapId: road().startMap, impactEnergy
		}, {
			start: new Date(TEST_NOW.getTime() - 1000), end: new Date(TEST_NOW.getTime() + 1000)
		});
	};

	beforeEach(() => {
		memory = mockSkyMemory();
		missions = vi.spyOn(MissionsController, "update").mockResolvedValue(undefined as never);
		vi.spyOn(Materials, "giveMaterial").mockResolvedValue(undefined);
		vi.spyOn(materialLoot, "updateCollectMaterialsMission").mockResolvedValue(undefined);
		vi.spyOn(PlayerBadgesManager, "addBadge").mockResolvedValue(true);
		vi.spyOn(Maps, "isOnContinent").mockReturnValue(true);
	});

	describe("the astronomer", () => {
		it("gives the telescope at the first meeting, which opens the sky notebook", async () => {
			const player = createTestPlayer({ money: 0 });
			const first = await runSmallEvent(space, player);
			const packet = packetOf(first.response, SmallEventSpacePacket);
			const reward = QuestConstants.SKY_NOTEBOOK.STEP_REWARDS.meetAstronomer;
			expect(packet.telescopeGiven).toBe(true);
			expect(packet.questReward).toEqual(reward);
			expect(player.money).toBe(reward.money);
			expect(player.experience).toBe(reward.experience);
			expect(packetOf(first.response, QuestUpdatedPacket).quest).toEqual({
				questId: "skyNotebook", stepsDone: 1
			});
			expect(memory.items).toContain(`${player.id}:${SPECIAL_ITEMS.TELESCOPE}`);
			expect(missions).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
				missionId: "meetAllOracles", params: { oracleId: "space" }
			});

			const again = packetOf((await runSmallEvent(space, player)).response, SmallEventSpacePacket);
			expect(again.telescopeGiven).toBe(false);
			expect(again.questReward).toBeUndefined();
			expect(player.money).toBe(reward.money);
		});

		it("tells a covered sky when nothing is known", async () => {
			const packet = packetOf((await runSmallEvent(space, createTestPlayer())).response, SmallEventSpacePacket);
			expect(packet.dayObject).toBeUndefined();
			expect(packet.fireball).toBeUndefined();
			expect(packet.agenda).toEqual([]);
		});

		it("tells the fallen fireball, the asteroid of the day and the agenda of two days", async () => {
			addFireball();
			memory.add(SKY_EVENT_TYPES.DAY_OBJECT, { asteroid }, { externalId: "2026-11-14" });
			const inAnHour = {
				start: new Date(TEST_NOW.getTime() + 3_600_000), end: new Date(TEST_NOW.getTime() + 7_200_000)
			};
			memory.add(SKY_EVENT_TYPES.RENDEZVOUS, { asteroid }, inAnHour);
			memory.add(SKY_EVENT_TYPES.AURORA, {
				kp: 6, band: AURORA_BANDS.NORTH
			}, {
				...inAnHour, externalId: "2026-11-14"
			});
			memory.add(SKY_EVENT_TYPES.AURORA_FORECAST, { kp: 6 }, {
				...inAnHour, externalId: "2026-11-14"
			});
			memory.add(SKY_EVENT_TYPES.FULL_MOON, { peak: 0 }, {
				start: new Date(TEST_NOW.getTime() + 49 * 3_600_000), end: new Date(TEST_NOW.getTime() + 50 * 3_600_000)
			});

			const packet = packetOf((await runSmallEvent(space, createTestPlayer())).response, SmallEventSpacePacket);
			expect(packet.fireball?.details.type).toBe(SKY_EVENT_TYPES.FIREBALL);
			expect(packet.dayObject).toEqual(asteroid);
			expect(packet.agenda.map(event => event.details.type)).toEqual([SKY_EVENT_TYPES.RENDEZVOUS, SKY_EVENT_TYPES.AURORA]);
		});

		it("never lets the rendezvous push the rarer events out of the agenda, told in the order of the sky", async () => {
			const at = (hours: number): { start: Date; end: Date } => ({
				start: new Date(TEST_NOW.getTime() + hours * 3_600_000), end: new Date(TEST_NOW.getTime() + (hours + 1) * 3_600_000)
			});
			for (let hours = 1; hours <= SkyConstants.AGENDA_MAX_ENTRIES; hours++) {
				memory.add(SKY_EVENT_TYPES.RENDEZVOUS, { asteroid }, at(hours));
			}
			memory.add(SKY_EVENT_TYPES.GRAZER, { asteroid }, at(40));

			const { agenda } = packetOf((await runSmallEvent(space, createTestPlayer())).response, SmallEventSpacePacket);
			expect(agenda).toHaveLength(SkyConstants.AGENDA_MAX_ENTRIES);
			expect(agenda.at(-1)?.details.type).toBe(SKY_EVENT_TYPES.GRAZER);
			expect(agenda.map(event => event.startDate)).toEqual([...agenda.map(event => event.startDate)].sort((a, b) => a - b));
		});
	});

	describe("the crater", () => {
		it("only shows up on the road of the fireball, once per fireball", async () => {
			const player = createTestPlayer({ mapLinkId: road().id });
			expect(await crater.canBeExecuted(player as never, {} as never)).toBe(false);
			addFireball();
			expect(await crater.canBeExecuted(player as never, {} as never)).toBe(true);
			const elsewhere = createTestPlayer({ mapLinkId: MapLinkDataController.instance.getLinksOfMainContinent().at(-1)!.id });
			expect(await crater.canBeExecuted(elsewhere as never, {} as never)).toBe(false);
			await runSmallEvent(crater, player);
			expect(await crater.canBeExecuted(player as never, {} as never)).toBe(false);
		});

		it("gives meteoric iron and rare materials according to the impact", async () => {
			addFireball(4);
			const player = createTestPlayer({ mapLinkId: road().id });
			const packet = packetOf((await runSmallEvent(crater, player)).response, SmallEventCraterPacket);
			expect(packet.loot[0]).toEqual({
				materialId: SkyConstants.FIREBALL.METEORIC_IRON_MATERIAL_ID, quantity: 3
			});
			expect(packet.loot.slice(1).reduce((total, material) => total + material.quantity, 0)).toBe(2);
			expect(packet.loot.slice(1).every(material => material.materialId !== SkyConstants.FIREBALL.METEORIC_IRON_MATERIAL_ID)).toBe(true);
			expect(Materials.giveMaterial).toHaveBeenCalledTimes(packet.loot.length);
			expect(materialLoot.updateCollectMaterialsMission).toHaveBeenCalledWith(expect.anything(), expect.anything(), packet.loot);

			// The fragment is kept for the notebook, credited once the previous steps are done
			expect(memory.observations).toHaveLength(1);
			expect(packet.questReward).toBeUndefined();
		});

		it("tells an error without any crater", async () => {
			const run = await runSmallEvent(crater, createTestPlayer({ mapLinkId: road().id }));
			expect(packetsOf(run.response, SmallEventCraterPacket)).toEqual([]);
		});
	});

	describe("a pet found during an aurora night", () => {
		let givenColors: boolean[];

		beforeEach(() => {
			givenColors = [];
			vi.spyOn(PetEntities, "generateRandomPetEntityNotGuild").mockImplementation(() => {
				const pet = {
					typeId: 1,
					sex: "m",
					giveToPlayer: vi.fn(function (this: { iridescent: boolean }) {
						givenColors.push(this.iridescent);
						return Promise.resolve(2);
					})
				};
				return pet as never;
			});
			memory.add(SKY_EVENT_TYPES.AURORA, {
				kp: 9, band: AURORA_BANDS.CONTINENT
			}, {
				start: new Date(TEST_NOW.getTime() - 1000), end: new Date(TEST_NOW.getTime() + 1000)
			});
		});

		it("keeps its colors, and pets come out more often", async () => {
			const player = createTestPlayer({ mapLinkId: road().id });
			packetOf((await runSmallEvent(findPet, player)).response, SmallEventFindPetPacket);
			expect(givenColors).toEqual([true]);
			expect(await findPet.getWeightMultiplier!(player as never)).toBe(SkyConstants.AURORA.FIND_PET_WEIGHT_MULTIPLIER);
		});

		it("is an ordinary pet away from the aurora", async () => {
			memory.events.length = 0;
			const player = createTestPlayer({ mapLinkId: road().id });
			packetOf((await runSmallEvent(findPet, player)).response, SmallEventFindPetPacket);
			expect(givenColors).toEqual([false]);
			expect(await findPet.getWeightMultiplier!(player as never)).toBe(1);
		});
	});
});
