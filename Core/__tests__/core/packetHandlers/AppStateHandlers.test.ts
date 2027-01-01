import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APP_KEYCLOAK_ID, dispatch
} from "./PacketDispatchFixture";
import "../../../src/core/packetHandlers/handlers/AppStateHandlers";
import { asPlayer } from "../ModelStubs";
import { Players } from "../../../src/core/database/game/models/Player";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { PlayerBadges } from "../../../src/core/database/game/models/PlayerBadges";
import {
	seenFlags, withSeen
} from "../../../src/core/appState/AppState";
import {
	CommandAppStateReq, CommandAppStateRes
} from "../../../../Lib/src/packets/commands/CommandAppStatePacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { Badge } from "../../../../Lib/src/types/Badge";
import { PendingReveal } from "../../../../Lib/src/types/AppState";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";

const PLAYER_ID = 7;
const FIRST_REVEAL: PendingReveal = {
	id: 1, memorable: { at: 1000 }
};
const SECOND_REVEAL: PendingReveal = {
	id: 2, memorable: { at: 2000 }
};

type StateRow = Pick<PlayerMissionsInfo, "appSeen" | "pendingReveals"> & { save: () => Promise<void> };

describe("what the app has shown, kept on the character", () => {
	/** The committed row: a locked read gets a copy, and only a save brings its changes back. */
	let row: Omit<StateRow, "save">;
	let badges: Map<Badge, boolean>;

	function readRow(): PlayerMissionsInfo {
		const copy: StateRow = {
			...row,
			save: () => {
				row = {
					appSeen: copy.appSeen, pendingReveals: copy.pendingReveals
				};
				return Promise.resolve();
			}
		};
		return copy as unknown as PlayerMissionsInfo;
	}

	beforeEach(() => {
		row = {
			appSeen: withSeen(0, ["journeyRecorded"]),
			pendingReveals: JSON.stringify([FIRST_REVEAL, SECOND_REVEAL])
		};
		badges = new Map([[Badge.RICH, false], [Badge.POWERFUL_GUILD, false]]);
		vi.spyOn(Players, "getOrRegister").mockResolvedValue(asPlayer({
			id: PLAYER_ID, keycloakId: APP_KEYCLOAK_ID
		}));
		vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockImplementation(() => Promise.resolve(readRow()));
		vi.spyOn(PlayerMissionsInfo, "withLocked").mockImplementation((_playerId, body) => body(readRow()));
		vi.spyOn(PlayerBadges, "findAll").mockImplementation(() => Promise.resolve([...badges]
			.filter(([, revealed]) => !revealed)
			.map(([badge]) => ({ badge }) as PlayerBadges)));
		vi.spyOn(PlayerBadges, "update").mockImplementation((_values, options) => {
			for (const badge of (options.where as { badge: Badge[] }).badge) {
				badges.set(badge, true);
			}
			return Promise.resolve([badges.size]);
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("tells what was seen and what is still to show, without locking the row for a mere read", async () => {
		const response = await dispatch(CommandAppStateReq);

		expect(response).toEqual([
			makePacket(CommandAppStateRes, {
				seen: ["journeyRecorded"],
				reveals: [FIRST_REVEAL, SECOND_REVEAL],
				unrevealedBadges: [Badge.RICH, Badge.POWERFUL_GUILD]
			})
		]);
		expect(PlayerMissionsInfo.withLocked).not.toHaveBeenCalled();
	});

	it("records what the app just showed and answers the state after the change", async () => {
		const response = await dispatch(CommandAppStateReq, {
			seen: ["royalSeal"], acknowledged: [FIRST_REVEAL.id]
		});

		expect(response).toEqual([
			makePacket(CommandAppStateRes, {
				seen: ["journeyRecorded", "royalSeal"],
				reveals: [SECOND_REVEAL],
				unrevealedBadges: [Badge.RICH, Badge.POWERFUL_GUILD]
			})
		]);
		expect(seenFlags(row.appSeen)).toEqual(["journeyRecorded", "royalSeal"]);
		expect(row.pendingReveals).toBe(JSON.stringify([SECOND_REVEAL]));
	});

	it("keeps a reveal credited between the first read and the lock", async () => {
		const credited: PendingReveal = {
			id: 3, memorable: { at: 3000 }
		};
		vi.mocked(PlayerMissionsInfo.withLocked).mockImplementation((_playerId, body) => {
			row.pendingReveals = JSON.stringify([FIRST_REVEAL, SECOND_REVEAL, credited]);
			return body(readRow());
		});

		const [state] = await dispatch(CommandAppStateReq, { acknowledged: [FIRST_REVEAL.id, SECOND_REVEAL.id] });

		expect(state).toMatchObject({ reveals: [credited] });
		expect(row.pendingReveals).toBe(JSON.stringify([credited]));
	});

	it("does not tell again a badge the app just celebrated", async () => {
		const [state] = await dispatch(CommandAppStateReq, { revealedBadges: [Badge.RICH] });

		expect(state).toMatchObject({ unrevealedBadges: [Badge.POWERFUL_GUILD] });
		expect(badges).toEqual(new Map([[Badge.RICH, true], [Badge.POWERFUL_GUILD, false]]));
	});

	it.each([
		["an unknown flag", { seen: ["journeyRecorded", "announced.casino"] }],
		["a list of flags which is not one", { seen: "royalSeal" }],
		["an id which is not whole", { acknowledged: [1.5] }],
		["an unknown badge", { revealedBadges: ["cheater"] }],
		["a badge which is not a text", { revealedBadges: [{ badge: Badge.RICH }] }]
	])("refuses the whole change for %s, and writes nothing", async (_reason, fields) => {
		const before = { ...row };

		const response = await dispatch(CommandAppStateReq, {
			seen: ["royalSeal"], acknowledged: [FIRST_REVEAL.id], revealedBadges: [Badge.RICH], ...fields
		});

		expect(response).toEqual([makePacket(ErrorInternalPacket, { reason: "Invalid app state change" })]);
		expect(row).toEqual(before);
		expect(badges.get(Badge.RICH)).toBe(false);
		expect(Players.getOrRegister).not.toHaveBeenCalled();
	});
});
