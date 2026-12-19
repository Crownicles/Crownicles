import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { MapConstants } from "../../../Lib/src/constants/MapConstants";

type ActivityExitServiceModule = typeof import("../../src/core/report/ReportActivityExitService");
type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type MapLinkModule = typeof import("../../src/data/MapLink");
type ReportPacketsModule = typeof import("../../../Lib/src/packets/commands/CommandReportPacket");

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const RACE_ROUNDS = 3;
const INITIAL_HEALTH = 100;

/**
 * Two clicks on « Se réveiller » or « Repartir » (the report and the refusal of a command, or a double click) leave the
 * activity once: the second one finds no activity to leave under the lock of the player
 */
describe("leaving an activity twice at once", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let exits: ActivityExitServiceModule;
	let playerMod: PlayerModelModule;
	let mapLinks: MapLinkModule;
	let packets: ReportPacketsModule;

	beforeAll(async () => {
		env = await setupCoreForTests("activityexitsrace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		exits = loadProductionModule<ActivityExitServiceModule>("core/report/ReportActivityExitService");
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		mapLinks = loadProductionModule<MapLinkModule>("data/MapLink");
		packets = loadProductionModule<ReportPacketsModule>("../../Lib/src/packets/commands/CommandReportPacket");
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function createPlayerIn(keycloakId: string, activity: Effect, minutes: number): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId,
			level: 50,
			health: INITIAL_HEALTH,
			effectId: activity.id,
			effectDuration: minutes,
			effectEndDate: new Date(now + minutes * MINUTE_MS / 2),
			startTravelDate: new Date(now - HOUR_MS),
			mapLinkId: mapLinks.MapLinkDataController.instance.getLinksByMapStart(MapConstants.LOCATIONS_IDS.ROAD_OF_WONDERS)[0].id
		});
		await env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo.create({ playerId: player.id });
		return player;
	}

	async function twoCallers(player: PlayerType): Promise<[PlayerType, PlayerType]> {
		return await runAllOrThrow([
			playerMod.Player.findByPk(player.id),
			playerMod.Player.findByPk(player.id)
		]) as [PlayerType, PlayerType];
	}

	it("wakes the player up once, tired once", async () => {
		for (let round = 0; round < RACE_ROUNDS; round++) {
			const player = await createPlayerIn(`wake-race-${round}`, Effect.SLEEPING, 180);
			const callers = await twoCallers(player);
			const responses: CrowniclesPacket[][] = [[], []];

			await runAllOrThrow(callers.map((caller, index) => exits.handleWakeUp(caller, responses[index])));

			const fresh = await Player.findByPk(player.id);
			expect(fresh?.effectId).toBe(Effect.NO_EFFECT.id);
			expect(fresh?.affectionId).toBe(Effect.TIRED.id);
			const answers = responses.flat();
			const awake = answers.filter(packet => packet instanceof packets.CommandReportWakeUpRes);
			expect(awake).toHaveLength(1);
			expect(awake[0]).toMatchObject({
				affectionNotice: { sheet: { affectionId: Effect.TIRED.id } },
				recovery: { healthRecovered: expect.any(Number) }
			});
			expect(answers.map(packet => packet.constructor.name)).not.toContain("PlayerAffectionFallenPacket");
			expect(answers.map(packet => packet.constructor.name)).not.toContain("PlayerAlterationEndedPacket");
			expect(answers.filter(packet => packet instanceof packets.CommandReportWakeUpRefusedRes)).toHaveLength(1);
		}
	});

	it("takes the health of setting off once, and leaves the player slow", async () => {
		for (let round = 0; round < RACE_ROUNDS; round++) {
			const player = await createPlayerIn(`set-off-race-${round}`, Effect.FEET_HURT, 110);
			const callers = await twoCallers(player);
			const responses: CrowniclesPacket[][] = [[], []];

			await runAllOrThrow(callers.map((caller, index) => exits.handleSetOff(caller, responses[index])));

			const answers = responses.flat();
			const setOff = answers.filter((packet): packet is InstanceType<ReportPacketsModule["CommandReportSetOffRes"]> => packet instanceof packets.CommandReportSetOffRes);
			expect(setOff).toHaveLength(1);
			expect(answers.filter(packet => packet instanceof packets.CommandReportSetOffRefusedRes)).toHaveLength(1);
			const fresh = await Player.findByPk(player.id);
			expect(fresh?.effectId).toBe(Effect.NO_EFFECT.id);
			expect(fresh?.affectionId).toBe(Effect.SLOW.id);
			expect(fresh?.health).toBe(INITIAL_HEALTH - setOff[0].healthLost);
			expect(fresh?.health).toBeGreaterThan(0);
		}
	});
});
