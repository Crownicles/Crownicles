import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {CommandPlayerSearchPacketRes} from "../../../Lib/src/packets/commands/CommandPlayerSearchPacket";
import {CrowniclesLogger} from "../../../Lib/src/logs/CrowniclesLogger";
import {PlayerSearchReq} from "../../../WsPackets/src/fromClient/PlayerSearchReq";
import {UnlockPlayerReq} from "../../../WsPackets/src/fromClient/PlayerUtilityReq";
import {PetSellToPlayerReq} from "../../../WsPackets/src/fromClient/PetManagementReq";
import PlayerSearchClientTranslator from "../../src/packets/fromClient/translators/PlayerSearchClientTranslator";
import PlayerSearchServerTranslator from "../../src/packets/fromServer/translators/PlayerSearchServerTranslator";
import PlayerUtilityClientTranslator from "../../src/packets/fromClient/translators/PlayerUtilityClientTranslator";
import PetManagementClientTranslator from "../../src/packets/fromClient/translators/PetManagementClientTranslator";
import {PlayerNameDirectory} from "../../src/services/PlayerNameDirectory";
import {PlayerSearchLimits} from "../../src/constants/PlayerSearchLimits";
import {WebSocketServer} from "../../src/services/WebSocketServer";
import {playerReference, resolvePlayerReference} from "../../src/services/PlayerReference";
import {InvalidClientPacketError} from "../../src/packets/fromClient/InvalidClientPacketError";

const {getUser} = vi.hoisted(() => ({getUser: vi.fn()}));
vi.mock("../../src/index", () => ({keycloakConfig: {}}));
vi.mock("../../src/mqtt/MqttManager", () => ({MqttManager: {}}));
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({KeycloakUtils: {getUserByKeycloakId: getUser}}));

function contextOf(keycloakId: string): PacketContext {
	return {keycloakId, packetId: "request", frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}};
}

function search(keycloakId: string, request: object = {}): ReturnType<typeof PlayerSearchClientTranslator.search> {
	return PlayerSearchClientTranslator.search(contextOf(keycloakId), Object.assign(new PlayerSearchReq(), {search: " Alar ", purpose: "guildInvite", ...request}));
}

describe("looking for a player by name", () => {
	const dispatch = vi.spyOn(WebSocketServer, "dispatchPacketsToClient");
	const directory = vi.spyOn(PlayerNameDirectory, "search");
	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
		dispatch.mockReset();
		directory.mockReset().mockResolvedValue(["private-alaric"]);
	});
	afterEach(() => {
		vi.clearAllTimers();
		vi.useRealTimers();
	});

	it("hands Core the accounts whose name matches", async () => {
		expect(await search("chief")).toEqual({keycloakIds: ["private-alaric"], purpose: "guildInvite"});
		expect(directory).toHaveBeenCalledWith("Alar");
	});

	it("looks for a profile to read", async () => {
		expect(await search("chief", {purpose: "profile"})).toEqual({keycloakIds: ["private-alaric"], purpose: "profile"});
	});

	it.each([{search: "a "}, {search: "a".repeat(33)}, {search: 12}, {purpose: "spy"}, {purpose: undefined}])("refuses %o as a client mistake", async request => {
		await expect(search("chief", request)).rejects.toThrow(InvalidClientPacketError);
		expect(directory).not.toHaveBeenCalled();
	});

	it("stops a player who searches without end, reconnected or not, and leaves the others alone", async () => {
		for (let sent = 0; sent < PlayerSearchLimits.RESERVE; sent++) {
			expect(await search("collector")).not.toBeNull();
		}
		directory.mockClear();
		expect(await search("collector")).toBeNull();
		expect(directory).not.toHaveBeenCalled();
		expect(dispatch).toHaveBeenCalledWith("collector", [{id: "request", name: "PlayerSearchRes", packet: {outcome: {type: "tooMany"}}}]);
		expect(await search("someone-else")).not.toBeNull();

		vi.advanceTimersByTime(PlayerSearchLimits.FORGET_AFTER);
		expect(await search("collector")).not.toBeNull();
	});

	it("says so when the names cannot be read, instead of leaving the app waiting", async () => {
		directory.mockRejectedValue(new Error("Keycloak is down"));
		expect(await search("unlucky")).toBeNull();
		expect(dispatch).toHaveBeenCalledWith("unlucky", [{id: "request", name: "PlayerSearchRes", packet: {outcome: {type: "unavailable"}}}]);
	});

	it("shows a player by name and handle, never by account nor email", async () => {
		getUser.mockImplementation((_config: object, id: string) => Promise.resolve(id === "private-alaric"
			? {isError: false, payload: {user: {username: "discord-123", email: "alaric@example.test", attributes: {gameUsername: ["Alaric"], discordId: ["123"]}}}}
			: {isError: true}));
		const {outcome} = await PlayerSearchServerTranslator.found(contextOf("chief"), makePacket(CommandPlayerSearchPacketRes, {players: [
			{keycloakId: "private-alaric", level: 42, classId: 4, obstacle: "alreadyInGuild"},
			{keycloakId: "private-nameless", level: 1, classId: 0}
		]}));
		expect(outcome).toEqual({type: "found", players: [{playerRef: expect.any(String), name: "Alaric", level: 42, classId: 4, obstacle: "alreadyInGuild"}]});
		expect(JSON.stringify(outcome)).not.toMatch(/private|example\.test|123/);
		expect(resolvePlayerReference(outcome.type === "found" ? outcome.players[0].playerRef : "")).toBe("private-alaric");
	});
});

describe("what is done with a player found", () => {
	const CONTEXT = contextOf("asker");
	it("targets the account behind the handle", async () => {
		const playerRef = playerReference("private-alaric");
		expect(await PlayerUtilityClientTranslator.unlockPlayer(CONTEXT, Object.assign(new UnlockPlayerReq(), {playerRef}))).toEqual({askedPlayer: {keycloakId: "private-alaric"}});
		expect(await PetManagementClientTranslator.sellToPlayer(CONTEXT, Object.assign(new PetSellToPlayerReq(), {playerRef, price: 300}))).toEqual({price: 300, askedPlayer: {keycloakId: "private-alaric"}});
		expect(() => PetManagementClientTranslator.sellToPlayer(CONTEXT, Object.assign(new PetSellToPlayerReq(), {playerRef, price: 0.5}))).toThrow(InvalidClientPacketError);
	});
	it("never falls back on the asker with a forged handle", async () => {
		const {askedPlayer} = await PlayerUtilityClientTranslator.unlockPlayer(CONTEXT, Object.assign(new UnlockPlayerReq(), {playerRef: "forged"}));
		expect(askedPlayer.keycloakId).toBeTruthy();
		expect(askedPlayer.keycloakId).not.toBe(CONTEXT.keycloakId);
	});
});
