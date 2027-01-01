import {beforeEach, describe, expect, it, vi} from "vitest";
import type {PlayerNameDirectory as Directory} from "../../src/services/PlayerNameDirectory";
import {PlayerSearchLimits} from "../../src/constants/PlayerSearchLimits";
import {CrowniclesLogger} from "../../../Lib/src/logs/CrowniclesLogger";

const {getPage, getByName} = vi.hoisted(() => ({getPage: vi.fn(), getByName: vi.fn()}));
vi.mock("../../src/index", () => ({keycloakConfig: {}}));
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({KeycloakUtils: {getUsersPage: getPage, getUsersByGameUsername: getByName}}));

type Account = {id: string; username: string; email: string; attributes?: {gameUsername?: string[]}};

function account(id: string, name?: string): Account {
	return {id, username: `discord-${id}`, email: `${id}@mail.test`, ...name ? {attributes: {gameUsername: [name]}} : {}};
}

function ok(users: Account[]): object {
	return {isError: false, payload: {users}};
}

let accounts: Account[];
let directory: typeof Directory;

describe("the names of the players", () => {
	beforeEach(async () => {
		vi.useFakeTimers();
		vi.resetModules();
		vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
		accounts = [];
		getPage.mockReset().mockImplementation((_config: object, first: number, max: number) => Promise.resolve(ok(accounts.slice(first, first + max))));
		getByName.mockReset().mockResolvedValue(ok([]));
		({PlayerNameDirectory: directory} = await import("../../src/services/PlayerNameDirectory"));
	});

	it("are found whatever their case and accents, the closest first", async () => {
		accounts = [account("inside", "Le Grand Élan"), account("start", "élancé"), account("exact", "Elan"), account("other", "Bob")];
		expect(await directory.search("éLAN")).toEqual(["exact", "start", "inside"]);
	});

	it("never include a login nor an email", async () => {
		accounts = [account("4242"), account("77", "Alaric")];
		expect(await directory.search("discord")).toEqual([]);
		expect(await directory.search("mail")).toEqual([]);
		expect(await directory.search("4242")).toEqual([]);
	});

	it("are read page by page, once for everyone, then again only when they get old", async () => {
		accounts = Array.from({length: PlayerSearchLimits.PAGE_SIZE + 1}, (_, index) => account(`${index}`, `Player${index}`));
		await Promise.all([directory.search("player0"), directory.search("player1")]);
		expect(await directory.search(`player${PlayerSearchLimits.PAGE_SIZE}`)).toEqual([`${PlayerSearchLimits.PAGE_SIZE}`]);
		expect(getPage).toHaveBeenCalledTimes(2);

		accounts = [account("new", "Player0")];
		vi.advanceTimersByTime(PlayerSearchLimits.NAMES_LIFETIME);
		expect(await directory.search("player0")).toEqual(["0"]);
		await vi.waitFor(async () => expect(await directory.search("player0")).toEqual(["new"]));
	});

	it("find someone who has just joined by their whole name", async () => {
		accounts = [account("old", "Alaric le Vieux")];
		getByName.mockResolvedValue(ok([account("new", "Alaric")]));
		expect(await directory.search("Alaric")).toEqual(["new", "old"]);
		getByName.mockResolvedValue({isError: true});
		expect(await directory.search("Alaric")).toEqual(["old"]);
	});

	it("are read again after a failure", async () => {
		getPage.mockResolvedValueOnce({isError: true});
		await expect(directory.search("alaric")).rejects.toThrow();
		accounts = [account("1", "Alaric")];
		expect(await directory.search("alaric")).toEqual(["1"]);
	});

	it("are limited to what Core can look at", async () => {
		accounts = Array.from({length: PlayerSearchLimits.MAX_CANDIDATES + 10}, (_, index) => account(`${index}`, `Alaric ${index}`));
		expect(await directory.search("alaric")).toHaveLength(PlayerSearchLimits.MAX_CANDIDATES);
	});
});
