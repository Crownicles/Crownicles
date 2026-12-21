import {
	describe, expect, it, vi
} from "vitest";

import { exportLogsPlayerStats } from "../../../../src/commands/admin/gdpr/exporters/LogsPlayerStatsExporter";
import { LogsPlayersTeleportationsLegacy } from "../../../../src/core/database/logs/models/LogsPlayersTeleportationsLegacy";
import { GDPRCsvFiles } from "../../../../src/commands/admin/gdpr/CSVUtils";

const LEGACY_ROW = {
	originMapLinkId: 103, newMapLinkId: 2, date: 100
};

vi.mock("../../../../src/commands/admin/gdpr/CSVUtils", () => ({
	streamToCSV: vi.fn((model: unknown, _where: unknown, transform: (row: unknown) => object) =>
		Promise.resolve(model === LogsPlayersTeleportationsLegacy ? JSON.stringify(transform(LEGACY_ROW)) : ""))
}));

describe("GDPR export of the legacy teleportations", () => {
	it("names the ids as game map links, unlike the ids of the converted teleportations", async () => {
		const csvFiles: GDPRCsvFiles = {};

		await exportLogsPlayerStats(1, csvFiles);

		expect(JSON.parse(csvFiles["logs/27_teleportations_legacy.csv"])).toEqual({
			originGameMapLinkId: LEGACY_ROW.originMapLinkId,
			newGameMapLinkId: LEGACY_ROW.newMapLinkId,
			date: LEGACY_ROW.date
		});
		expect(csvFiles).not.toHaveProperty(["logs/27_teleportations.csv"]);
	});
});
