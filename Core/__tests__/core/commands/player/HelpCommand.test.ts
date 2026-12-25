import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/packetHandlers/PacketHandler", () => ({
	packetHandler: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor
}));
vi.mock("../../../../src/core/missions/MissionsController", () => ({
	MissionsController: { update: vi.fn().mockResolvedValue(undefined) }
}));
vi.mock("../../../../src/core/utils/withLockedPlayerAndMissionsSafe", () => ({
	withLockedPlayerAndMissionsSafe: vi.fn((player: unknown, _context: string, body: (lockedPlayer: unknown) => Promise<void>) => body(player))
}));

import HelpCommand from "../../../../src/commands/player/HelpCommand";
import Player, { Players } from "../../../../src/core/database/game/models/Player";
import { MissionsController } from "../../../../src/core/missions/MissionsController";
import {
	CrowniclesPacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";

async function help(keycloakId?: string): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await new HelpCommand().execute(response, { keycloakId } as PacketContext);
	return response;
}

describe("help command", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("counts the help command for the campaign of a registered player", async () => {
		const player = { id: 7, banned: false } as Player;
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValue(player);
		const response = await help("keycloak");
		expect(MissionsController.update).toHaveBeenCalledWith(player, response, { missionId: "commandHelp" });
	});

	it("never registers someone who only reads the help, nor counts it for a banned player", async () => {
		const register = vi.spyOn(Players, "getOrRegister");
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValueOnce(null)
			.mockResolvedValueOnce({ id: 8, banned: true } as Player);
		expect(await help("newcomer")).toEqual([]);
		expect(await help("banned")).toEqual([]);
		expect(register).not.toHaveBeenCalled();
		expect(MissionsController.update).not.toHaveBeenCalled();
	});
});
