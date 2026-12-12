import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));
vi.mock("../../../../src/core/missions/MissionsController", () => ({
	MissionsController: { update: vi.fn().mockResolvedValue(undefined) }
}));

import { MapCommand } from "../../../../src/commands/player/MapCommand";
import { Maps } from "../../../../src/core/maps/Maps";
import { MapLinkDataController } from "../../../../src/data/MapLink";
import { MapConstants } from "../../../../../Lib/src/constants/MapConstants";
import {
	CommandMapDisplayRes, CommandMapPacketReq
} from "../../../../../Lib/src/packets/commands/CommandMapPacket";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import type Player from "../../../../src/core/database/game/models/Player";
import { LANGUAGE } from "../../../../../Lib/src/Language";

const CLAIRE_DE_VILLE = { id: 23, type: "ci" };
const BOUG_COTON = { id: 6, type: "vi" };

function travelling(departureId: number, destination: { id: number; type: string } = CLAIRE_DE_VILLE): Player {
	return {
		mapLinkId: 81,
		getPreviousMap: () => ({ id: departureId }),
		getDestination: () => destination
	} as unknown as Player;
}

async function mapOf(player: Player): Promise<CommandMapDisplayRes> {
	const response: CrowniclesPacket[] = [];
	await new MapCommand().execute(response, player, { language: LANGUAGE.FRENCH } as CommandMapPacketReq);
	return response.find(packet => packet instanceof CommandMapDisplayRes) as CommandMapDisplayRes;
}

describe("map command", () => {
	beforeEach(() => {
		vi.spyOn(Maps, "isArrived").mockReturnValue(false);
		vi.spyOn(MapLinkDataController.instance, "getById").mockReturnValue({ id: 81 } as never);
	});

	it("shows the city a newcomer heads to on the road leaving the king's castle, which has no picture", async () => {
		const map = await mapOf(travelling(MapConstants.LOCATIONS_IDS.RECEPTION_ROOM, BOUG_COTON));
		expect(map.mapLink).toEqual({
			name: `${LANGUAGE.FRENCH}_6_`, fallback: "en_6_", forced: false
		});
	});

	it("shows the road between two places, named after its ends in increasing order", async () => {
		expect((await mapOf(travelling(30))).mapLink.name).toBe(`${LANGUAGE.FRENCH}_23_30_`);
		expect((await mapOf(travelling(10))).mapLink.name).toBe(`${LANGUAGE.FRENCH}_10_23_`);
	});
});
