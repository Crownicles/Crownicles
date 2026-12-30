import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/utils/withLockedEntitiesSafe", () => ({ withLockedEntitiesSafe: vi.fn() }));

import { getAThousandPointsShopItem } from "../../../src/core/utils/MissionShopItems";
import { withLockedEntitiesSafe } from "../../../src/core/utils/withLockedEntitiesSafe";
import { Players } from "../../../src/core/database/game/models/Player";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	CommandMissionShopAlreadyBoughtPointsThisWeek, CommandMissionShopKingsFavor
} from "../../../../Lib/src/packets/commands/CommandMissionShopPacket";
import { Constants } from "../../../../Lib/src/constants/Constants";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { asPlayer } from "../ModelStubs";

const PLAYER_ID = 3;
const context = {} as PacketContext;
let missionsInfo: {
	hasBoughtPointsThisWeek: boolean; save: ReturnType<typeof vi.fn>;
};

describe("the king's favor", () => {
	beforeEach(() => {
		missionsInfo = {
			hasBoughtPointsThisWeek: false, save: vi.fn()
		};
		const player = asPlayer({
			id: PLAYER_ID,

			// Like the real one under a blessing of the score, which raises the amount it was given
			addScore: vi.fn((parameters: { amount: number }) => {
				parameters.amount *= 2;
				return Promise.resolve();
			}),
			save: vi.fn()
		});
		vi.spyOn(Players, "getById").mockResolvedValue(player);
		vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({} as never);
		vi.mocked(withLockedEntitiesSafe).mockImplementation(async (_keys, _label, body) => {
			await body([player, missionsInfo] as never);
			return true;
		});
	});

	it("announces the points a blessing really gave", async () => {
		const response: CrowniclesPacket[] = [];
		expect(await getAThousandPointsShopItem().buyCallback(response, PLAYER_ID, context, 1)).toBe(true);
		expect(response).toEqual([expect.any(CommandMissionShopKingsFavor)]);
		expect(response[0]).toMatchObject({ amount: 2 * Constants.MISSION_SHOP.THOUSAND_POINTS });
		expect(missionsInfo.hasBoughtPointsThisWeek).toBe(true);
	});

	it("is granted once a week", async () => {
		missionsInfo.hasBoughtPointsThisWeek = true;
		const response: CrowniclesPacket[] = [];
		expect(await getAThousandPointsShopItem().buyCallback(response, PLAYER_ID, context, 1)).toBe(false);
		expect(response).toEqual([expect.any(CommandMissionShopAlreadyBoughtPointsThisWeek)]);
	});
});
