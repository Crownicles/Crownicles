import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { Guild as GuildType } from "../../src/core/database/game/models/Guild";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import type { CommandReportGuildDomainDepositTreasuryRes } from "../../../Lib/src/packets/commands/CommandReportPacket";
import type { MissionsCompletedPacket } from "../../../Lib/src/packets/events/MissionsCompletedPacket";
import { TimeConstants } from "../../../Lib/src/constants/TimeConstants";

type GuildDomainShopModule = typeof import("../../src/core/report/ReportCityGuildDomainShopService");

const AMOUNT = 2000;
const STARTING_MONEY = 5000;
const MISSION_OBJECTIVE = 1500;
const MISSION_MONEY = 300;

/**
 * Regression test for #5230: the money given to the guild completed the `spendMoney` missions and paid them,
 * but their completion was pushed in a discarded list, so the player was never told
 */
describe("guild treasury deposit missions", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let Guild: ModelStatic<GuildType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let guildDomainShop: GuildDomainShopModule;

	beforeAll(async () => {
		env = await setupCoreForTests("treasurydepositmissions");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		Guild = models.Guild as ModelStatic<GuildType>;
		MissionSlot = models.MissionSlot as ModelStatic<MissionSlotType>;
		guildDomainShop = loadProductionModule<GuildDomainShopModule>("core/report/ReportCityGuildDomainShopService");
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function createSpender(keycloakId: string): Promise<{ playerId: number; guildId: number }> {
		const player = await Player.create({
			keycloakId, level: 50, money: STARTING_MONEY
		});
		const guild = await Guild.create({
			name: keycloakId, chiefId: player.id, treasury: 0
		});
		await Player.update({ guildId: guild.id }, { where: { id: player.id } });
		await env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo.create({ playerId: player.id });
		await MissionSlot.create({
			playerId: player.id,
			missionId: "spendMoney",
			missionVariant: 3,
			missionObjective: MISSION_OBJECTIVE,
			numberDone: 472,
			expiresAt: new Date(Date.now() + TimeConstants.MS_TIME.DAY),
			gemsToWin: 0,
			pointsToWin: 0,
			xpToWin: 0,
			moneyToWin: MISSION_MONEY
		});
		return {
			playerId: player.id, guildId: guild.id
		};
	}

	it.each([
		{
			keycloakId: "treasury-reimburse", isReimburse: true
		},
		{
			keycloakId: "treasury-deposit", isReimburse: false
		}
	])("answers $keycloakId, then announces the mission the spent money completed", async ({
		keycloakId, isReimburse
	}) => {
		const {
			playerId, guildId
		} = await createSpender(keycloakId);
		const response: CrowniclesPacket[] = [];

		await guildDomainShop.handleGuildDomainDepositTreasury(keycloakId, {
			amount: AMOUNT, isReimburse
		}, response);

		expect(response.map(packet => packet.constructor.name)).toEqual([
			"CommandReportGuildDomainDepositTreasuryRes",
			"MissionsCompletedPacket"
		]);
		const [answer, completion] = response as [CommandReportGuildDomainDepositTreasuryRes, MissionsCompletedPacket];
		expect(completion.keycloakId).toBe(keycloakId);
		expect(completion.missions).toEqual([expect.objectContaining({
			missionId: "spendMoney", missionObjective: MISSION_OBJECTIVE
		})]);

		// The reward is paid once, and the answer reports the balances that were persisted
		const player = await Player.findByPk(playerId, { rejectOnEmpty: true });
		const guild = await Guild.findByPk(guildId, { rejectOnEmpty: true });
		expect(player.money).toBe(STARTING_MONEY - AMOUNT + MISSION_MONEY);
		expect(answer.newPlayerMoney).toBe(player.money);
		expect(answer.newTreasury).toBe(guild.treasury);
		expect(guild.treasury).toBe(answer.treasuryDeposited);
	});
});
