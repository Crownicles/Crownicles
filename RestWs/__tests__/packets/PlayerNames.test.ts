import {beforeEach, describe, expect, it, vi} from "vitest";
import {resolvePlayerName} from "../../src/packets/fromServer/PlayerDisplay";
import {resolveAskedPlayer} from "../../src/packets/fromClient/AskedPlayerResolver";
import {InvalidClientPacketError} from "../../src/packets/fromClient/InvalidClientPacketError";
import {CrowniclesLogger} from "../../../Lib/src/logs/CrowniclesLogger";
import type {PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import type {AskedPlayer} from "../../../WsPackets/src/objects/AskedPlayer";

const {getUser} = vi.hoisted(() => ({getUser: vi.fn()}));
vi.mock("../../src/index", () => ({keycloakConfig: {}}));
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({KeycloakUtils: {getUserByKeycloakId: getUser}}));

const CONTEXT = {keycloakId: "asker"} as PacketContext;

describe("the name of a player", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
	});

	it("prefers the one chosen for the game", async () => {
		getUser.mockResolvedValue({isError: false, payload: {user: {username: "login", attributes: {gameUsername: ["Hero"]}}}});
		await expect(resolvePlayerName("id")).resolves.toBe("Hero");
		getUser.mockResolvedValue({isError: false, payload: {user: {username: "login"}}});
		await expect(resolvePlayerName("id")).resolves.toBe("login");
	});

	it("is unknown rather than fatal when Keycloak refuses or cannot be reached", async () => {
		getUser.mockResolvedValue({isError: true});
		await expect(resolvePlayerName("id")).resolves.toBeNull();
		getUser.mockRejectedValue(new TypeError("fetch failed"));
		await expect(resolvePlayerName("id")).resolves.toBeNull();
		await expect(resolvePlayerName()).resolves.toBeNull();
	});
});

describe("the player a request is about", () => {
	it("is the one asked for, or the asker", () => {
		expect(resolveAskedPlayer(CONTEXT, {keycloakId: "other"})).toEqual({keycloakId: "other"});
		expect(resolveAskedPlayer(CONTEXT, {rank: 3})).toEqual({rank: 3});
		expect(resolveAskedPlayer(CONTEXT, {})).toEqual({keycloakId: "asker"});
	});

	it.each([undefined, null, "other", {keycloakId: 3}, {rank: "first"}, {rank: 1.5}])("refuses %o as a client mistake", asked => {
		expect(() => resolveAskedPlayer(CONTEXT, asked as unknown as AskedPlayer)).toThrow(InvalidClientPacketError);
	});
});
