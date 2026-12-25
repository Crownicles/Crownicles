import {
	afterAll, beforeAll, describe, expect, it, vi
} from "vitest";
import { QueryInterface } from "sequelize";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	initModel as initLogsPlayers, LogsPlayers
} from "../../src/core/database/logs/models/LogsPlayers";
import {
	initModel as initAlterations, LogsAlterations
} from "../../src/core/database/logs/models/LogsAlterations";
import {
	initModel as initAlterationEnds, LogsPlayersAlterationEnds
} from "../../src/core/database/logs/models/LogsPlayersAlterationEnds";
import { up as createAlterationEndsTable } from "../../src/core/database/logs/migrations/046-alteration-ends";
import {
	LOGGED_ALTERATION_END_CAUSES, LogsAlterationEndLogger
} from "../../src/core/database/logs/LogsAlterationEndLogger";
import { Effect } from "../../../Lib/src/types/Effect";
import { COOKED_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";

vi.mock("../../src/app", () => ({ crowniclesInstance: {} }));
vi.mock("../../src/bootstrap", () => ({ botConfig: {} }));

let env: IntegrationTestEnvironment;

beforeAll(async () => {
	env = await setupIntegrationDb("alteration_ends");
	initLogsPlayers(env.sequelize);
	initAlterations(env.sequelize);
	await env.sequelize.sync();
	await createAlterationEndsTable({ context: env.sequelize.getQueryInterface() as QueryInterface });
	initAlterationEnds(env.sequelize);
}, 60_000);

afterAll(async () => {
	if (env) {
		await env.teardown();
	}
}, 60_000);

describe("Logs of the ends of the alterations", () => {
	it("logs the alteration, the number of its cause and the alteration that follows it", async () => {
		await new LogsAlterationEndLogger().logAlterationEnd("feverishPlayer", {
			alterationId: Effect.FEVERISH.id,
			cause: COOKED_REMEDIES.HERBAL_TEA,
			followingAlterationId: Effect.FREEZING.id,
			livedMinutes: 60,
			savedMinutes: 120
		});

		const player = await LogsPlayers.findOne({ where: { keycloakId: "feverishPlayer" } });
		const [end] = await LogsPlayersAlterationEnds.findAll({ where: { playerId: player?.id } });
		const alterationNames = new Map((await LogsAlterations.findAll()).map(alteration => [alteration.id, alteration.alteration]));

		expect(end).toMatchObject({
			cause: LOGGED_ALTERATION_END_CAUSES[COOKED_REMEDIES.HERBAL_TEA],
			livedMinutes: 60,
			savedMinutes: 120
		});
		expect(alterationNames.get(end.alterationId)).toBe(Effect.FEVERISH.id);
		expect(alterationNames.get(end.followingAlterationId ?? -1)).toBe(Effect.FREEZING.id);
	});
});
