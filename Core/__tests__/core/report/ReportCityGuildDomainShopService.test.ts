import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/app", () => ({
	crowniclesInstance: { logsDatabase: { logGuildTreasuryDeposit: vi.fn().mockResolvedValue(undefined) } }
}));
vi.mock("../../../src/core/missions/MissionsController", () => ({
	MissionsController: { update: vi.fn() }
}));
vi.mock("../../../../Lib/src/locks/withLockedEntities", async importOriginal => ({
	...await importOriginal<typeof import("../../../../Lib/src/locks/withLockedEntities")>(),
	withLockedEntities: vi.fn()
}));

import { handleGuildDomainDepositTreasury } from "../../../src/core/report/ReportCityGuildDomainShopService";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { Guild } from "../../../src/core/database/game/models/Guild";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import { crowniclesInstance } from "../../../src/app";
import { withLockedEntities } from "../../../../Lib/src/locks/withLockedEntities";
import {
	GUILD_DOMAIN_ERROR, GuildDomainConstants
} from "../../../../Lib/src/constants/GuildDomainConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { MissionsCompletedPacket } from "../../../../Lib/src/packets/events/MissionsCompletedPacket";
import {
	asPlayer, CityHandlerPlayer, describePackets, lockedEntitiesOf, makeHandlerGuild, makeHandlerPlayer
} from "./CityHandlerFixture";

const KEYCLOAK_ID = "city-handler-player";
const GUILD_ID = 7;
const TREASURY = 100;
const AMOUNT = 2000;
const PENALTY = GuildDomainConstants.computeTreasuryPenalty(AMOUNT);

const logs = crowniclesInstance?.logsDatabase;

type Depositor = CityHandlerPlayer & {
	guildId: number | null; debt: number; isMoneyFrozen: () => boolean;
};

function makeDepositor(money: number, overrides: Partial<Pick<Depositor, "guildId" | "debt">> = {}): Depositor {
	const depositor = Object.assign(makeHandlerPlayer(money), {
		guildId: GUILD_ID, debt: 0, ...overrides
	});
	return Object.assign(depositor, { isMoneyFrozen: () => depositor.debt > 0 });
}

/**
 * The player as read before the lock and the same row read again under it, which may have changed meanwhile
 */
function setup(depositor: Depositor, lockedPlayer: Depositor = depositor): ReturnType<typeof makeHandlerGuild> {
	const guild = makeHandlerGuild({
		id: GUILD_ID, treasury: TREASURY
	});
	const resolve = lockedEntitiesOf([
		[Guild, GUILD_ID, guild],
		[Player, depositor.id, lockedPlayer],
		[PlayerMissionsInfo, depositor.id, {}]
	]);
	vi.mocked(Players.getByKeycloakId).mockResolvedValue(asPlayer(depositor));
	vi.mocked(withLockedEntities).mockImplementation((keys, callback) => callback(resolve(keys) as never));
	return guild;
}

async function deposit(amount: number, isReimburse?: boolean): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await handleGuildDomainDepositTreasury(KEYCLOAK_ID, {
		amount, ...isReimburse === undefined ? {} : { isReimburse }
	}, response);
	return response;
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(Players, "getByKeycloakId");
	vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({} as PlayerMissionsInfo);
	vi.mocked(MissionsController.update).mockImplementation(player => Promise.resolve(player));
});

describe("handleGuildDomainDepositTreasury", () => {
	it("gives the whole reimbursement to the treasury", async () => {
		const player = makeDepositor(AMOUNT + 5);
		const guild = setup(player);

		const response = await deposit(AMOUNT, true);

		expect(guild.treasury).toBe(TREASURY + AMOUNT);
		expect(player.money).toBe(5);
		expect(describePackets(response)).toEqual([["CommandReportGuildDomainDepositTreasuryRes", {
			treasuryDeposited: AMOUNT, newPlayerMoney: 5, newTreasury: TREASURY + AMOUNT
		}]]);
		expect(logs?.logGuildTreasuryDeposit).toHaveBeenCalledWith({
			keycloakId: KEYCLOAK_ID, guild, grossAmount: AMOUNT, treasuryDeposited: AMOUNT, penalty: 0, isReimburse: true
		});
	});

	it("withholds the penalty from a deposit that is not a reimbursement", async () => {
		const player = makeDepositor(AMOUNT);
		const guild = setup(player);
		expect(PENALTY).toBeGreaterThan(0);

		await deposit(AMOUNT);

		expect(guild.treasury).toBe(TREASURY + AMOUNT - PENALTY);
		expect(player.money).toBe(0);
		expect(logs?.logGuildTreasuryDeposit).toHaveBeenCalledWith(expect.objectContaining({
			penalty: PENALTY, isReimburse: false
		}));
	});

	it.each([
		{
			name: "a reimbursement", isReimburse: true
		},
		{
			name: "a deposit", isReimburse: false
		}
	])("announces the missions completed by the money spent on $name, after its answer (#5230)", async ({ isReimburse }) => {
		const player = makeDepositor(AMOUNT);
		setup(player);
		const spendCompletion = new MissionsCompletedPacket();
		const depositCompletion = new MissionsCompletedPacket();
		player.spendMoney.mockImplementation(({ response }: { response: CrowniclesPacket[] }) => {
			response.push(spendCompletion);
			return Promise.resolve();
		});
		vi.mocked(MissionsController.update).mockImplementation((updated, response) => {
			response.push(depositCompletion);
			return Promise.resolve(updated);
		});

		const response = await deposit(AMOUNT, isReimburse);

		// Discord consumes the first packet as the answer to the deposit (#4380)
		expect(response).toHaveLength(3);
		expect(response[0].constructor.name).toBe("CommandReportGuildDomainDepositTreasuryRes");
		expect(response[1]).toBe(spendCompletion);
		expect(response[2]).toBe(depositCompletion);
	});

	it.each([
		{
			name: "a player without guild", player: makeDepositor(AMOUNT, { guildId: null }), amount: AMOUNT, error: GUILD_DOMAIN_ERROR.NO_GUILD
		},
		{
			name: "an amount below one coin", player: makeDepositor(AMOUNT), amount: 0.5, error: GUILD_DOMAIN_ERROR.INVALID_AMOUNT
		},
		{
			name: "more money than the player has", player: makeDepositor(AMOUNT - 1), amount: AMOUNT, error: GUILD_DOMAIN_ERROR.NOT_ENOUGH_MONEY
		}
	])("refuses $name without locking anything", async ({
		player, amount, error
	}) => {
		setup(player);

		const response = await deposit(amount, true);

		expect(describePackets(response)).toEqual([["CommandReportGuildDomainDepositTreasuryErrorRes", { error }]]);
		expect(withLockedEntities).not.toHaveBeenCalled();
		expect(MissionsController.update).not.toHaveBeenCalled();
	});

	it("refuses a player whose money is frozen by a debt", async () => {
		setup(makeDepositor(AMOUNT, { debt: 10 }));

		const response = await deposit(AMOUNT, true);

		expect(describePackets(response)).toEqual([["ErrorMoneyFrozenByDebtPacket", { debt: 10 }]]);
		expect(withLockedEntities).not.toHaveBeenCalled();
	});

	it("refuses the deposit when the money was spent before the lock, without progressing any mission", async () => {
		const lockedPlayer = makeDepositor(AMOUNT - 1);
		const guild = setup(makeDepositor(AMOUNT), lockedPlayer);

		const response = await deposit(AMOUNT, true);

		expect(describePackets(response)).toEqual([["CommandReportGuildDomainDepositTreasuryErrorRes", { error: GUILD_DOMAIN_ERROR.NOT_ENOUGH_MONEY }]]);
		expect(guild.treasury).toBe(TREASURY);
		expect(lockedPlayer.spendMoney).not.toHaveBeenCalled();
		expect(logs?.logGuildTreasuryDeposit).not.toHaveBeenCalled();
		expect(MissionsController.update).not.toHaveBeenCalled();
	});
});
