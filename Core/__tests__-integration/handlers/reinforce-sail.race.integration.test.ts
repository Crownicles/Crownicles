import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { Material as MaterialType } from "../../src/core/database/game/models/Material";
import type {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import type { ReactionCollectorCreationPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	CommandReportReinforceSailAcceptPacketRes, CommandReportReinforceSailUnavailablePacketRes
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import { Effect } from "../../../Lib/src/types/Effect";

type ReportSailModule = typeof import("../../src/core/report/ReportSailService");
type ReactionsCollectorModule = typeof import("../../src/core/utils/ReactionsCollector");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");
type MapsModule = typeof import("../../src/core/maps/Maps");

const N_CONCURRENT = 10;
const RETURN_BOAT = 1999;
const LINEN = 37;
const STOCK = 50;
const SPENT = 2;

describe("reinforce sail race", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let Material: ModelStatic<MaterialType>;
	let reportSail: ReportSailModule;
	let collectors: ReactionsCollectorModule;
	let maps: MapsModule;

	beforeAll(async () => {
		env = await setupCoreForTests("reinforce_sail_race");
		const { models } = env.crownicles.gameDatabase.sequelize;
		Player = models.Player as ModelStatic<PlayerType>;
		Material = models.Material as ModelStatic<MaterialType>;
		reportSail = loadProductionModule<ReportSailModule>("core/report/ReportSailService");
		collectors = loadProductionModule<ReactionsCollectorModule>("core/utils/ReactionsCollector");
		maps = loadProductionModule<MapsModule>("core/maps/Maps");

		// The map cache is only filled by the start of the bot
		loadProductionModule<MapCacheModule>("core/maps/MapCache").MapCache.boatExitMapLinks = [RETURN_BOAT];
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	it(`spends the materials once and arrives across ${N_CONCURRENT} concurrent acceptances`, async () => {
		const player = await Player.create({
			keycloakId: "race-reinforce-sail",
			mapLinkId: RETURN_BOAT,
			effectId: Effect.NO_EFFECT.id,
			startTravelDate: new Date(Date.now() - 60_000)
		});
		await Material.create({
			playerId: player.id, materialId: LINEN, quantity: STOCK
		});

		const offers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const offer: CrowniclesPacket[] = [];
			await reportSail.offerToReinforceSail(player, {} as PacketContext, offer);
			return offer[0] as ReactionCollectorCreationPacket;
		}));
		const responses: CrowniclesPacket[] = [];
		await runAllOrThrow(offers.map(offer => collectors.ReactionCollectorController.reactPacket(responses, {
			id: offer.id, keycloakId: player.keycloakId, reactionIndex: 0
		} as Parameters<typeof collectors.ReactionCollectorController.reactPacket>[1])));

		const answers = responses.map(packet => packet.constructor.name);
		expect(answers.filter(name => name === CommandReportReinforceSailAcceptPacketRes.name)).toHaveLength(1);
		expect(answers.filter(name => name === CommandReportReinforceSailUnavailablePacketRes.name)).toHaveLength(N_CONCURRENT - 1);
		expect((await Material.findOne({ where: { playerId: player.id } }))?.quantity).toBe(STOCK - SPENT);
		const arrived = await Player.findByPk(player.id);
		expect(arrived && maps.Maps.isArrived(arrived, new Date())).toBe(true);
	});
});
