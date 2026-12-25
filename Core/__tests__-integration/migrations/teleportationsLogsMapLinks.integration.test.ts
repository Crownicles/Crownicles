import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import { createConnection } from "mariadb";
import { QueryTypes } from "sequelize";
import { getIntegrationDbConfig } from "../_setup";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import { botConfig } from "../../src/bootstrap";
import {
	MapLink, MapLinkDataController
} from "../../src/data/MapLink";
import type { LogsDatabase as LogsDatabaseType } from "../../src/core/database/logs/LogsDatabase";

type BootstrapModule = typeof import("../../src/bootstrap");
type LogsDatabaseModule = typeof import("../../src/core/database/logs/LogsDatabase");

const LAST_MIGRATION_BEFORE_TELEPORTATIONS_LOGS_MAP_LINKS = "046-alteration-ends.js";

const UNKNOWN_GAME_MAP_LINK_ID = 99999;

// Id 103 went from map 23 to map 21 when teleportations were already logged, and goes elsewhere now
const REMAPPED_GAME_MAP_LINK_ID = 103;

const PLACEHOLDER_LOGS_MAP_LINK = {
	start: 60000, end: 60001
};

type TeleportationWithMapLinks = {
	playerId: number;
	originMapLinkId: number;
	newMapLinkId: number;
	originStart: number;
	originEnd: number;
	newStart: number;
	newEnd: number;
};

function getGameMapLink(id: number): MapLink {
	const gameMapLink = MapLinkDataController.instance.getById(id);
	if (!gameMapLink) {
		throw new Error(`Unknown game map link ${id}`);
	}
	return gameMapLink;
}

describe("Logs migration 047: teleportations use the logs map link ids", () => {
	let env: CoreTestEnvironment;
	let distBootstrap: BootstrapModule;
	let logsDatabase: LogsDatabaseType;

	beforeAll(async () => {
		env = await setupCoreForTests("teleportationlogs");

		distBootstrap = loadProductionModule<BootstrapModule>("bootstrap");
		distBootstrap.setBotConfigForTests(botConfig);
		const { LogsDatabase } = loadProductionModule<LogsDatabaseModule>("core/database/logs/LogsDatabase");
		logsDatabase = new LogsDatabase();
		await logsDatabase.init(false);
	});

	afterAll(async () => {
		await logsDatabase?.sequelize?.close();
		distBootstrap?.setBotConfigForTests(null);
		const dbConfig = getIntegrationDbConfig();
		const adminConn = await createConnection({
			host: dbConfig.host,
			port: dbConfig.port,
			user: dbConfig.rootUser,
			password: dbConfig.rootPassword
		});
		try {
			await adminConn.query(`DROP DATABASE IF EXISTS \`${env.prefix}_logs\`;`);
		}
		finally {
			await adminConn.end();
		}
		await env?.teardown();
	});

	it("converts the unambiguous game ids, keeps the others in the legacy table, and can run again", async () => {
		const gameMapLink1 = getGameMapLink(1);
		const gameMapLink2 = getGameMapLink(2);
		const gameMapLink6 = getGameMapLink(6);

		await logsDatabase.umzug.up({ to: LAST_MIGRATION_BEFORE_TELEPORTATIONS_LOGS_MAP_LINKS });

		await logsDatabase.sequelize.query(
			"INSERT INTO map_links (id, `start`, `end`) VALUES (1, :placeholderStart, :placeholderEnd), (2, :start1, :end1), (3, :start2, :end2)",
			{
				replacements: {
					placeholderStart: PLACEHOLDER_LOGS_MAP_LINK.start,
					placeholderEnd: PLACEHOLDER_LOGS_MAP_LINK.end,
					start1: gameMapLink1.startMap,
					end1: gameMapLink1.endMap,
					start2: gameMapLink2.startMap,
					end2: gameMapLink2.endMap
				}
			}
		);
		await logsDatabase.sequelize.query(
			`INSERT INTO players_teleportations (playerId, originMapLinkId, newMapLinkId, date) VALUES
				(1, 1, 2, 100),
				(2, 2, 1, 100),
				(3, 6, 1, 100),
				(4, 1, ${UNKNOWN_GAME_MAP_LINK_ID}, 100),
				(5, ${REMAPPED_GAME_MAP_LINK_ID}, 2, 100)`
		);

		await logsDatabase.umzug.up();

		await expect(logsDatabase.umzug.pending()).resolves.toEqual([]);
		const teleportations = await logsDatabase.sequelize.query<TeleportationWithMapLinks>(
			`SELECT teleportation.playerId, teleportation.originMapLinkId, teleportation.newMapLinkId,
				origin.\`start\` AS originStart, origin.\`end\` AS originEnd,
				destination.\`start\` AS newStart, destination.\`end\` AS newEnd
			FROM players_teleportations teleportation
			INNER JOIN map_links origin ON origin.id = teleportation.originMapLinkId
			INNER JOIN map_links destination ON destination.id = teleportation.newMapLinkId
			ORDER BY teleportation.playerId`,
			{ type: QueryTypes.SELECT }
		);

		expect(teleportations.map(teleportation => teleportation.playerId)).toEqual([1, 2, 3]);

		expect(teleportations[0]).toMatchObject({
			originMapLinkId: 2,
			newMapLinkId: 3
		});
		expect(teleportations[1]).toMatchObject({
			originMapLinkId: 3,
			newMapLinkId: 2
		});

		expect(teleportations[2]).toMatchObject({
			originStart: gameMapLink6.startMap,
			originEnd: gameMapLink6.endMap,
			newStart: gameMapLink1.startMap,
			newEnd: gameMapLink1.endMap,
			newMapLinkId: 2
		});

		const selectLegacy = (): Promise<object[]> => logsDatabase.sequelize.query(
			"SELECT playerId, originMapLinkId, newMapLinkId FROM players_teleportations_legacy ORDER BY playerId",
			{ type: QueryTypes.SELECT }
		);
		const legacyRows = [
			{
				playerId: 4, originMapLinkId: 1, newMapLinkId: UNKNOWN_GAME_MAP_LINK_ID
			},
			{
				playerId: 5, originMapLinkId: REMAPPED_GAME_MAP_LINK_ID, newMapLinkId: 2
			}
		];
		await expect(selectLegacy()).resolves.toEqual(legacyRows);

		// Running it a second time must not convert the converted ids again
		const selectConverted = (): Promise<object[]> => logsDatabase.sequelize.query(
			"SELECT * FROM players_teleportations ORDER BY playerId",
			{ type: QueryTypes.SELECT }
		);
		const convertedRows = await selectConverted();
		await logsDatabase.umzug.down();
		await logsDatabase.umzug.up();
		await expect(selectConverted()).resolves.toEqual(convertedRows);
		await expect(selectLegacy()).resolves.toEqual(legacyRows);

		const [{ count }] = await logsDatabase.sequelize.query<{ count: number | bigint }>(
			"SELECT COUNT(*) AS count FROM map_links",
			{ type: QueryTypes.SELECT }
		);
		expect(Number(count)).toBe(4);
	});
});
