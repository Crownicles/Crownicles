import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { Material as MaterialType } from "../../src/core/database/game/models/Material";
import type { PlayerTalismans as PlayerTalismansType } from "../../src/core/database/game/models/PlayerTalismans";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import {
	QUEST_IDS, QuestConstants
} from "../../../Lib/src/constants/QuestConstants";
import {
	VeilQuestStepId, VeilTalismanConstants
} from "../../../Lib/src/constants/VeilTalismanConstants";

type VeilSettingModule = typeof import("../../src/core/report/ReportCityVeilSettingService");
type DuelModule = typeof import("../../src/core/quests/VeilTalismanDuel");
type ArenaVeteranModule = typeof import("../../src/core/smallEvents/arenaVeteran");
type LockModule = typeof import("../../src/core/utils/withLockedPlayerAndMissions");
type TalismansModule = typeof import("../../src/core/database/game/models/PlayerTalismans");

const STEPS = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN];
const N_CONCURRENT = 10;

describe("veil talisman quest race", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let Material: ModelStatic<MaterialType>;
	let PlayerTalismans: ModelStatic<PlayerTalismansType>;

	async function playerAt(keycloakId: string, step: VeilQuestStepId, money = 0): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId, money, level: 60
		});
		await PlayerTalismans.create({
			playerId: player.id, veilQuestStep: STEPS.indexOf(step), veilQuestStepDate: new Date()
		});
		return player;
	}

	async function concurrently(player: PlayerType, action: (stalePlayer: PlayerType, response: CrowniclesPacket[]) => Promise<void>): Promise<string[]> {
		const responses = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const response: CrowniclesPacket[] = [];
			await action((await Player.findByPk(player.id))!, response);
			return response;
		}));
		return responses.flat().map(packet => packet.constructor.name);
	}

	beforeAll(async () => {
		env = await setupCoreForTests("veil_talisman_race");
		const { models } = env.crownicles.gameDatabase.sequelize;
		Player = models.Player as ModelStatic<PlayerType>;
		Material = models.Material as ModelStatic<MaterialType>;
		PlayerTalismans = models.PlayerTalismans as ModelStatic<PlayerTalismansType>;
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	it("creates the talismans of a new player once when several quests read them together", async () => {
		const { PlayerTalismansManager } = loadProductionModule<TalismansModule>("core/database/game/models/PlayerTalismans");
		const player = await Player.create({ keycloakId: "veil-no-talismans" });

		const talismans = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => PlayerTalismansManager.getOfPlayer(player.id)));

		expect(talismans.map(({
			playerId, veilQuestStep, hasTalisman
		}) => [playerId, veilQuestStep, hasTalisman])).toEqual(Array.from({ length: N_CONCURRENT }, () => [player.id, 0, false]));
		expect(await PlayerTalismans.count({ where: { playerId: player.id } })).toBe(1);
	});

	it("sets the crystals and takes the money only once", async () => {
		const player = await playerAt("veil-setting", "royalSetting", VeilTalismanConstants.SETTING_PRICE * 3);
		const { handleVeilSettingReaction } = loadProductionModule<VeilSettingModule>("core/report/ReportCityVeilSettingService");

		const packets = await concurrently(player, handleVeilSettingReaction);

		expect(packets.filter(name => name === "CommandReportRoyalBlacksmithVeilSettingRes")).toHaveLength(1);
		expect(packets.filter(name => name === "CommandReportCityOfferChangedRes")).toHaveLength(N_CONCURRENT - 1);
		expect((await Player.findByPk(player.id))!.money).toBe(VeilTalismanConstants.SETTING_PRICE * 2);
		expect((await PlayerTalismans.findByPk(player.id))!.veilQuestStep).toBe(STEPS.indexOf("duel"));
	});

	it("takes the materials of a step only once, and none when one is missing", async () => {
		const player = await playerAt("veil-materials", "crystals");
		const materials = VeilTalismanConstants.MATERIALS.crystals;
		await Material.bulkCreate(materials.map(({
			materialId, quantity
		}) => ({
			playerId: player.id, materialId, quantity: quantity * 3
		})));
		const { smallEventFuncs } = loadProductionModule<ArenaVeteranModule>("core/smallEvents/arenaVeteran");
		const { withLockedPlayerAndMissions } = loadProductionModule<LockModule>("core/utils/withLockedPlayerAndMissions");
		const meet = (stalePlayer: PlayerType, response: CrowniclesPacket[]): Promise<void> => withLockedPlayerAndMissions(stalePlayer.id, async locked => {
			await smallEventFuncs.executeSmallEvent(locked, {
				response, context: {} as never, playerActiveObjects: {} as never
			});
		});
		const owned = async (): Promise<number[]> => (await Material.findAll({
			where: { playerId: player.id }, order: [["materialId", "ASC"]]
		})).map(material => material.quantity);

		await concurrently(player, meet);

		expect(await owned()).toEqual([...materials].sort((a, b) => a.materialId - b.materialId).map(({ quantity }) => quantity * 2));
		expect((await PlayerTalismans.findByPk(player.id))!.veilQuestStep).toBe(STEPS.indexOf("royalSetting"));

		// Back to the step with one material short
		await PlayerTalismans.update({ veilQuestStep: STEPS.indexOf("crystals") }, { where: { playerId: player.id } });
		await Material.update({ quantity: 1 }, {
			where: {
				playerId: player.id, materialId: materials[0].materialId
			}
		});
		const before = await owned();
		await concurrently(player, meet);
		expect(await owned()).toEqual(before);
		expect((await PlayerTalismans.findByPk(player.id))!.veilQuestStep).toBe(STEPS.indexOf("crystals"));
	});

	it("gives the talisman only once", async () => {
		const player = await playerAt("veil-duel", "duel");
		const { endDuel } = loadProductionModule<DuelModule>("core/quests/VeilTalismanDuel");

		const packets = await concurrently(player, (stalePlayer, response) => endDuel(stalePlayer, true, response));

		expect(packets.filter(name => name === "SmallEventArenaVeteranDuelPacket")).toHaveLength(1);
		const talismans = (await PlayerTalismans.findByPk(player.id))!;
		expect([talismans.hasVeilTalisman, talismans.veilQuestStep]).toEqual([true, STEPS.length]);
	});
});
