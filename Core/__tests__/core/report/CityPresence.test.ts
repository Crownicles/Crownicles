import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { Players } from "../../../src/core/database/game/models/Player";
import { Homes } from "../../../src/core/database/game/models/Home";
import { Apartments } from "../../../src/core/database/game/models/Apartment";
import { Guilds } from "../../../src/core/database/game/models/Guild";
import { getReportCity } from "../../../src/core/report/ReportViewService";
import {
	isAtGuildDomain, isAtLodging, isInOpenCity
} from "../../../src/core/report/CityPresence";

vi.mock("../../../src/core/database/game/models/Player", () => ({ Players: { getByKeycloakId: vi.fn() } }));
vi.mock("../../../src/core/database/game/models/Home", () => ({ Homes: { getOfPlayer: vi.fn() } }));
vi.mock("../../../src/core/database/game/models/Apartment", () => ({ Apartments: { getOfPlayerInCity: vi.fn() } }));
vi.mock("../../../src/core/database/game/models/Guild", () => ({ Guilds: { getById: vi.fn() } }));
vi.mock("../../../src/core/report/ReportViewService", () => ({ getReportCity: vi.fn() }));

const KEYCLOAK_ID = "traveller";

function visitor(overrides: {
	banned?: boolean; dead?: boolean; guildId?: number | null;
} = {}): void {
	vi.mocked(Players.getByKeycloakId).mockResolvedValue({
		id: 7, banned: overrides.banned ?? false, guildId: overrides.guildId ?? null, isDead: () => overrides.dead ?? false
	} as never);
}

describe("where a player may act in a city", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		visitor();
		vi.mocked(getReportCity).mockReturnValue({ id: "here" } as never);
		vi.mocked(Apartments.getOfPlayerInCity).mockResolvedValue(null);
	});

	it("opens the city to a player standing in it", async () => {
		await expect(isInOpenCity(KEYCLOAK_ID)).resolves.toBe(true);
	});

	it.each([
		["banned", { banned: true }],
		["dead", { dead: true }]
	])("closes the city to a %s player", async (_reason, overrides) => {
		visitor(overrides);
		await expect(isInOpenCity(KEYCLOAK_ID)).resolves.toBe(false);
	});

	it("closes the city to someone on the road, or unknown", async () => {
		vi.mocked(getReportCity).mockReturnValue(undefined);
		await expect(isInOpenCity(KEYCLOAK_ID)).resolves.toBe(false);
		vi.mocked(Players.getByKeycloakId).mockResolvedValue(null as never);
		await expect(isInOpenCity(KEYCLOAK_ID)).resolves.toBe(false);
	});

	it("opens the home in its own city, and elsewhere only through an apartment", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue({ cityId: "here" } as never);
		await expect(isAtLodging(KEYCLOAK_ID)).resolves.toBe(true);

		vi.mocked(Homes.getOfPlayer).mockResolvedValue({ cityId: "elsewhere" } as never);
		await expect(isAtLodging(KEYCLOAK_ID)).resolves.toBe(false);

		vi.mocked(Apartments.getOfPlayerInCity).mockResolvedValue({ id: 1 } as never);
		await expect(isAtLodging(KEYCLOAK_ID)).resolves.toBe(true);
		expect(Apartments.getOfPlayerInCity).toHaveBeenLastCalledWith(7, "here");
	});

	it("opens no home to a player without one, or away from the city", async () => {
		vi.mocked(Homes.getOfPlayer).mockResolvedValue(null);
		vi.mocked(Apartments.getOfPlayerInCity).mockResolvedValue({ id: 1 } as never);
		await expect(isAtLodging(KEYCLOAK_ID)).resolves.toBe(false);

		vi.mocked(Homes.getOfPlayer).mockResolvedValue({ cityId: "here" } as never);
		vi.mocked(getReportCity).mockReturnValue(undefined);
		await expect(isAtLodging(KEYCLOAK_ID)).resolves.toBe(false);
	});

	it("opens the guild domain only to its members, in its city", async () => {
		await expect(isAtGuildDomain(KEYCLOAK_ID)).resolves.toBe(false);

		visitor({ guildId: 3 });
		vi.mocked(Guilds.getById).mockResolvedValue({ domainCityId: "here" } as never);
		await expect(isAtGuildDomain(KEYCLOAK_ID)).resolves.toBe(true);

		vi.mocked(Guilds.getById).mockResolvedValue({ domainCityId: "elsewhere" } as never);
		await expect(isAtGuildDomain(KEYCLOAK_ID)).resolves.toBe(false);
	});
});
