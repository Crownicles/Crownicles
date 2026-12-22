import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APP_CONTEXT, APP_KEYCLOAK_ID, dispatch
} from "./PacketDispatchFixture";
import { AppTables } from "./AppTablesFixture";
import "../../../src/core/packetHandlers/handlers/PushDeviceHandlers";
import {
	CommandPushDeviceRegisterReq, CommandPushDeviceRes, CommandPushDevicesForgetReq, CommandPushDeviceUnregisterReq
} from "../../../../Lib/src/packets/commands/CommandPushDevicePacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	PUSH_PLATFORMS, PUSH_TOKEN_MAX_LENGTH, PushDevice
} from "../../../../Lib/src/types/PushDevices";
import { LANGUAGE } from "../../../../Lib/src/Language";

const PHONE: PushDevice = {
	token: "phone-token", platform: PUSH_PLATFORMS.IOS, sandbox: false, language: LANGUAGE.FRENCH
};
const OTHER_PLAYER = {
	...APP_CONTEXT, keycloakId: "other-player"
};

describe("devices the app is pushed to", () => {
	let tables: AppTables;

	beforeEach(() => {
		tables = new AppTables();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("binds the device to the player, and asks Discord once for the settings deciding what is pushed", async () => {
		const response = await dispatch(CommandPushDeviceRegisterReq, PHONE);
		await dispatch(CommandPushDeviceRegisterReq, {
			...PHONE, language: LANGUAGE.ENGLISH
		});

		expect(response).toEqual([makePacket(CommandPushDeviceRes, {})]);
		expect([...tables.devices.values()]).toEqual([
			{
				...PHONE, language: LANGUAGE.ENGLISH, keycloakId: APP_KEYCLOAK_ID
			}
		]);
		expect(tables.discordRequests()).toEqual([{ keycloakId: APP_KEYCLOAK_ID }]);
	});

	it.each([
		["an empty token", { token: "" }],
		["a token too long for its column", { token: "a".repeat(PUSH_TOKEN_MAX_LENGTH + 1) }],
		["an unknown push service", { platform: "windows" }],
		["a sandbox which is not a boolean", { sandbox: "true" }],
		["an unknown language", { language: "klingon" }]
	])("refuses %s, and registers nothing", async (_reason, fields) => {
		const response = await dispatch(CommandPushDeviceRegisterReq, {
			...PHONE, ...fields
		});

		expect(response).toEqual([makePacket(ErrorInternalPacket, { reason: "Invalid push device" })]);
		expect(tables.devices.size).toBe(0);
		expect(tables.preferences.size).toBe(0);
	});

	it("forgets the device when its player logs out, without an answer", async () => {
		await dispatch(CommandPushDeviceRegisterReq, PHONE);

		const response = await dispatch(CommandPushDeviceUnregisterReq, { token: PHONE.token });

		expect(response).toEqual([]);
		expect(tables.devices.size).toBe(0);
	});

	it("keeps a device another player logged in on since", async () => {
		await dispatch(CommandPushDeviceRegisterReq, PHONE);
		await dispatch(CommandPushDeviceRegisterReq, PHONE, OTHER_PLAYER);

		await dispatch(CommandPushDeviceUnregisterReq, { token: PHONE.token });

		expect(tables.devices.get(PHONE.token)?.keycloakId).toBe(OTHER_PLAYER.keycloakId);
	});

	it("does not let a malformed token reach the deletion", async () => {
		await dispatch(CommandPushDeviceRegisterReq, PHONE);

		await dispatch(CommandPushDeviceUnregisterReq, { token: { ne: "" } });

		expect(tables.devices.has(PHONE.token)).toBe(true);
	});

	it("forgets every device of a deleted account, and only them", async () => {
		await dispatch(CommandPushDeviceRegisterReq, PHONE);
		await dispatch(CommandPushDeviceRegisterReq, {
			...PHONE, token: "tablet-token"
		});
		await dispatch(CommandPushDeviceRegisterReq, {
			...PHONE, token: "neighbour-token"
		}, OTHER_PLAYER);

		expect(await dispatch(CommandPushDevicesForgetReq)).toEqual([]);

		expect([...tables.devices.keys()]).toEqual(["neighbour-token"]);
	});
});
