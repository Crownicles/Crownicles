import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/commands/player/ReportCommand", () => ({ default: { execute: vi.fn() } }));

import { ITestCommand } from "../../../src/core/CommandsTest";
import { commandInfo as forceReport } from "../../../src/commands/admin/testCommands/Map/ForceReportTestCommand";
import { commandInfo as smallEvent } from "../../../src/commands/admin/testCommands/Map/SmallEventTestCommand";
import ReportCommand from "../../../src/commands/player/ReportCommand";
import { Maps } from "../../../src/core/maps/Maps";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import Player from "../../../src/core/database/game/models/Player";
import {
	BigEvent, BigEventDataController
} from "../../../src/data/BigEvent";
import {
	MapLink, MapLinkDataController
} from "../../../src/data/MapLink";
import { SmallEventDataController } from "../../../src/data/SmallEvent";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";

const ROAD = { id: 12 } as MapLink;

function playerWith(state: {
	insideCity?: boolean; dead?: boolean;
} = {}): Player {
	return {
		mapLinkId: 12, nextEvent: 7, insideCity: state.insideCity ?? false, isDead: () => state.dead ?? false, save: vi.fn()
	} as unknown as Player;
}

async function run(command: ITestCommand, player: Player, arg: string): Promise<string | undefined> {
	return await command.execute?.(player, [arg], [], {} as PacketContext);
}

describe("forced events", () => {
	let startTravel: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		vi.mocked(ReportCommand.execute).mockReset();
		startTravel = vi.spyOn(Maps, "startTravel").mockResolvedValue();
		vi.spyOn(Maps, "isOnPveIsland").mockReturnValue(false);
		vi.spyOn(MapLinkDataController.instance, "getById").mockReturnValue(ROAD);
		vi.spyOn(BigEventDataController.instance, "getById").mockImplementation(id => (id === 26 ? {} : undefined) as BigEvent);
		vi.spyOn(SmallEventDataController.instance, "getKeys").mockReturnValue(["lottery"]);
		vi.spyOn(TravelTime, "timeTravel").mockResolvedValue();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each([
		["forcereport", forceReport, "26"],
		["smallEvent", smallEvent, "lottery"]
	])("%s leaves the city first, whose menu would open instead of the event", async (_name, command, arg) => {
		const player = playerWith({ insideCity: true });
		await run(command, player, arg);

		expect(startTravel).toHaveBeenCalledExactlyOnceWith(player, ROAD, expect.any(Number));
		expect(ReportCommand.execute).toHaveBeenCalledOnce();
		expect(startTravel.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(ReportCommand.execute).mock.invocationCallOrder[0]);
	});

	it("plays the forced event on the road, instead of the one kept for the next arrival", async () => {
		const player = playerWith();
		await run(forceReport, player, "26");

		expect(startTravel).not.toHaveBeenCalled();
		expect(TravelTime.timeTravel).toHaveBeenCalledOnce();
		expect(player.save).toHaveBeenCalled();
		expect(player.nextEvent).toBeNull();
		expect(vi.mocked(ReportCommand.execute).mock.lastCall?.at(-1)).toBe(26);
	});

	it.each([
		["an unknown event", forceReport, "999", {}, "l'ID 999"],
		["a dead player", forceReport, "26", { dead: true }, "mort"],
		["a dead player on a small event", smallEvent, "lottery", { dead: true }, "mort"]
	])("refuses %s", async (_case, command, arg, state, message) => {
		await expect(run(command, playerWith(state), arg)).rejects.toThrow(message);
		expect(ReportCommand.execute).not.toHaveBeenCalled();
	});

	it("refuses a big event on an island, where a fight starts", async () => {
		vi.mocked(Maps.isOnPveIsland).mockReturnValue(true);

		await expect(run(forceReport, playerWith(), "-1")).rejects.toThrow("île");
	});
});
