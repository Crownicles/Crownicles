import {
	beforeEach, describe, expect, it
} from "vitest";
import { MapCache } from "../../../src/core/maps/MapCache";
import { CommandUtils } from "../../../src/core/utils/CommandUtils";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementWherePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementWherePacket";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";

const MAP_LINKS: [WhereAllowed, number][] = [
	[WhereAllowed.CONTINENT, 1],
	[WhereAllowed.PVE_BOAT_ENTRY, 2],
	[WhereAllowed.PVE_ISLAND, 3],
	[WhereAllowed.PVE_BOAT_EXIT, 4]
];

function verify(mapLinkId: number, whereAllowed: WhereAllowed[]): {
	allowed: boolean; response: CrowniclesPacket[];
} {
	const response: CrowniclesPacket[] = [];
	return {
		allowed: CommandUtils.verifyWhereAllowed(mapLinkId, response, whereAllowed), response
	};
}

describe("CommandUtils.verifyWhereAllowed", () => {
	beforeEach(() => {
		MapCache.continentMapLinks = [1];
		MapCache.boatEntryMapLinks = [2];
		MapCache.pveIslandMapLinks = [3];
		MapCache.boatExitMapLinks = [4];
	});

	it.each(MAP_LINKS)("allows location %i on its own map links only", (location, ownMapLink) => {
		for (const [, mapLink] of MAP_LINKS) {
			const {
				allowed, response
			} = verify(mapLink, [location]);
			expect(allowed).toBe(mapLink === ownMapLink);
			expect(response.map(packet => packet.constructor)).toEqual(allowed ? [] : [RequirementWherePacket]);
		}
	});

	it("allows any of the given locations", () => {
		expect(verify(4, CommandUtils.WHERE.ALL_PVE_AND_BOAT).allowed).toBe(true);
		expect(verify(1, CommandUtils.WHERE.ALL_PVE_AND_BOAT).allowed).toBe(false);
	});

	it("allows everything everywhere, or while the player is on no map link", () => {
		expect(verify(999, CommandUtils.WHERE.EVERYWHERE)).toEqual({
			allowed: true, response: []
		});
		expect(verify(0, [WhereAllowed.PVE_ISLAND]).allowed).toBe(true);
	});
});
