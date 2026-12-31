import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/testCommands/PlayerCopy", () => ({ copyPlayer: vi.fn() }));
vi.mock("../../../src/commands/admin/testCommands/Player/ClaimScoreTestCommand", () => ({ loadKeycloakConfig: vi.fn() }));

import { commandInfo } from "../../../src/commands/admin/testCommands/Player/CopyPlayerTestCommand";
import { loadKeycloakConfig } from "../../../src/commands/admin/testCommands/Player/ClaimScoreTestCommand";
import { copyPlayer } from "../../../src/core/testCommands/PlayerCopy";
import Player from "../../../src/core/database/game/models/Player";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { KeycloakConfig } from "../../../../Lib/src/keycloak/KeycloakConfig";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";

const TESTER = {
	id: 1, level: 3
} as Player;
const BANANE = {
	id: 2, level: 73, keycloakId: "banane-id"
} as Player;

function user(id: string, gameUsername?: string): KeycloakUser {
	return {
		id, attributes: gameUsername ? { gameUsername: [gameUsername] } : undefined
	} as unknown as KeycloakUser;
}

async function run(name: string): Promise<string | undefined> {
	return await commandInfo.execute?.(TESTER, [name], [], {} as PacketContext);
}

describe("copyplayer", () => {
	beforeEach(() => {
		vi.mocked(copyPlayer).mockReset();
		vi.mocked(loadKeycloakConfig).mockReturnValue({} as KeycloakConfig);
		vi.spyOn(KeycloakUtils, "getAllUsers").mockResolvedValue({
			status: 200, isError: false, payload: { users: [user("service"), user("banane-id", "BananePlantain"), user("drapht-id", "Drapht")] }
		});
		vi.spyOn(Player, "findAll").mockResolvedValue([BANANE]);
		vi.spyOn(Player, "findByPk").mockResolvedValue(null);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("copies the player with the closest name", async () => {
		await expect(run("bananeplantin")).resolves.toContain("copie de BananePlantain");

		expect(Player.findAll).toHaveBeenCalledWith({ where: { keycloakId: ["banane-id"] } });
		expect(copyPlayer).toHaveBeenCalledExactlyOnceWith(BANANE, TESTER);
	});

	it("copies a player by id without asking Keycloak", async () => {
		vi.mocked(Player.findByPk).mockResolvedValue(BANANE);

		await expect(run("2")).resolves.toContain("copie de #2");
		expect(KeycloakUtils.getAllUsers).not.toHaveBeenCalled();
	});

	it.each<[string, string, () => void, string]>([
		["an unknown name", "zorglub", (): void => void vi.mocked(Player.findAll).mockResolvedValue([]), "Pseudos les plus proches : "],
		["a name shared by several players", "drapht", (): void => void vi.mocked(Player.findAll).mockResolvedValue([BANANE, TESTER]), "2 (niveau 73), 1 (niveau 3)"],
		["an unknown id", "99", (): void => undefined, "l'ID 99"],
		["the tester", "drapht", (): void => void vi.mocked(Player.findAll).mockResolvedValue([TESTER]), "déjà ce joueur"],
		["a server without Keycloak config", "drapht", (): void => void vi.mocked(loadKeycloakConfig).mockReturnValue(null), "keycloak.toml"],
		["an unreachable Keycloak", "drapht", (): void => void vi.mocked(KeycloakUtils.getAllUsers).mockResolvedValue({
			status: 500, isError: true, payload: {}
		} as never), "Keycloak ne répond pas"]
	])("copies nobody for %s", async (_case, name, prepare, message) => {
		prepare();

		await expect(run(name)).rejects.toThrow(message);
		expect(copyPlayer).not.toHaveBeenCalled();
	});
});
