import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { AdventureHistoryConstants } from "../../../../Lib/src/constants/AdventureHistoryConstants";
import { CommandAdventureHistoryRes } from "../../../../Lib/src/packets/commands/CommandAdventureHistoryPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import AdventureHistoryCommand from "../../../src/commands/player/AdventureHistoryCommand";
import { getAdventureHistory } from "../../../src/core/database/logs/requests/LogsAdventureHistoryRequests";
import type { Player } from "../../../src/core/database/game/models/Player";

vi.mock("../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (): void => undefined,
	CommandUtils: {
		DISALLOWED_EFFECTS: {}, WHERE: {}
	}
}));
vi.mock("../../../src/core/database/logs/requests/LogsAdventureHistoryRequests", () => ({ getAdventureHistory: vi.fn() }));

const NOW = new Date("2026-12-22T12:00:00Z");
const NOW_SECONDS = NOW.valueOf() / 1000;

async function readHistory(): Promise<CommandAdventureHistoryRes> {
	const response: CrowniclesPacket[] = [];
	await new AdventureHistoryCommand().execute(response, { keycloakId: "hero" } as Player, { page: 2 } as never, {} as PacketContext);
	expect(response).toHaveLength(1);
	return response[0] as CommandAdventureHistoryRes;
}

describe("AdventureHistoryCommand", () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
		return (): void => {
			vi.useRealTimers();
			vi.restoreAllMocks();
		};
	});

	it("tells the memories with the start of the window they come from", async () => {
		vi.mocked(getAdventureHistory).mockResolvedValue({
			entries: [], until: 5
		} as never);
		expect(await readHistory()).toMatchObject({
			available: true, until: 5, windowStartsAt: NOW_SECONDS - AdventureHistoryConstants.WINDOW_SECONDS
		});
	});

	it("answers that the memories are unavailable when the logs cannot be read, instead of leaving the player waiting", async () => {
		const logged = vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
		vi.mocked(getAdventureHistory).mockRejectedValue(new Error("logs are down"));
		expect(await readHistory()).toMatchObject({
			available: false, entries: []
		});
		expect(logged).toHaveBeenCalledOnce();
	});
});
