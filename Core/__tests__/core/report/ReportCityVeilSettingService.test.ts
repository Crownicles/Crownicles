import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/quests/Quests", () => ({ notifyQuestStepCompleted: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", () => ({
	withLockedPlayerAndMissionsSafe: (player: unknown, _context: string, body: (locked: unknown) => Promise<void>): Promise<void> => body(player)
}));

import { handleVeilSettingReaction } from "../../../src/core/report/ReportCityVeilSettingService";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";
import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	asPlayer, CityHandlerPlayer, describePackets, makeHandlerPlayer
} from "./CityHandlerFixture";

const SETTING_STEP = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN].indexOf("royalSetting");
const PRICE = VeilTalismanConstants.SETTING_PRICE;

describe("setting of the crystals of the veil talisman", () => {
	let talismans: {
		veilQuestStep: number; save: ReturnType<typeof vi.fn>;
	};

	async function set(player: CityHandlerPlayer): Promise<[string, Record<string, unknown>][]> {
		const response: CrowniclesPacket[] = [];
		await handleVeilSettingReaction(asPlayer(player), response);
		return describePackets(response);
	}

	beforeEach(() => {
		talismans = {
			veilQuestStep: SETTING_STEP, save: vi.fn().mockResolvedValue(undefined)
		};
		vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockResolvedValue(talismans as never);
	});

	it("completes the step for its price", async () => {
		const player = makeHandlerPlayer(PRICE + 5);
		expect(await set(player)).toEqual([["CommandReportRoyalBlacksmithVeilSettingRes", { price: PRICE }]]);
		expect(player.money).toBe(5);
		expect(player.spendMoney).toHaveBeenCalledWith(expect.objectContaining({ reason: NumberChangeReason.VEIL_SETTING }));
		expect(talismans.veilQuestStep).toBe(SETTING_STEP + 1);
	});

	it("only pays once", async () => {
		const player = makeHandlerPlayer(PRICE * 2);
		await set(player);
		expect(await set(player)).toEqual([["CommandReportCityOfferChangedRes", {}]]);
		expect(player.money).toBe(PRICE);
	});

	it("takes nothing from a player missing a coin", async () => {
		const player = makeHandlerPlayer(PRICE - 1);
		expect(await set(player)).toEqual([["CommandReportRoyalBlacksmithNotEnoughMoneyRes", { missingMoney: 1 }]]);
		expect(player.spendMoney).not.toHaveBeenCalled();
		expect(talismans.save).not.toHaveBeenCalled();
	});
});
