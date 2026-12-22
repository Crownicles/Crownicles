import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APP_CONTEXT, APP_KEYCLOAK_ID, dispatch
} from "../packetHandlers/PacketDispatchFixture";
import { buildPlayer } from "../database/models/PlayerRowFixture";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import {
	adminCommand, commandRequires, CommandUtils
} from "../../../src/core/utils/CommandUtils";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { MapCache } from "../../../src/core/maps/MapCache";
import {
	CrowniclesPacket, makePacket, PacketDirection, sendablePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ErrorBannedPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { BlockedPacket } from "../../../../Lib/src/packets/commands/BlockedPacket";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { RequirementLevelPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementLevelPacket";
import { RequirementRightPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementRightPacket";
import { RequirementWherePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementWherePacket";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { RightGroup } from "../../../../Lib/src/types/RightGroup";
import { WhereAllowed } from "../../../../Lib/src/types/WhereAllowed";

const REQUIRED_LEVEL = 5;
const CONTINENT_LINK = 1;
const ISLAND_LINK = 2;
const HOUR_MS = 3_600_000;

@sendablePacket(PacketDirection.FRONT_TO_BACK)
class StartedOnlyReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
class OpenToAllReq extends CrowniclesPacket {
	step?: string;
}

@sendablePacket(PacketDirection.FRONT_TO_BACK)
class AdminReq extends CrowniclesPacket {}

@sendablePacket(PacketDirection.NONE)
class ExecutedRes extends CrowniclesPacket {
	playerId?: number;
}

/** What the commands below do once accepted. */
let openToAll: (step?: string) => Promise<void>;

class RequirementCommands {
	@commandRequires(StartedOnlyReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: true,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		level: REQUIRED_LEVEL,
		whereAllowed: [WhereAllowed.CONTINENT]
	})
	static startedOnly(response: CrowniclesPacket[], player: Player): void {
		response.push(makePacket(ExecutedRes, { playerId: player.id }));
	}

	@commandRequires(OpenToAllReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	static async openToAll(response: CrowniclesPacket[], player: Player, packet: OpenToAllReq): Promise<void> {
		await openToAll(packet.step);
		response.push(makePacket(ExecutedRes, { playerId: player.id }));
	}

	@adminCommand(AdminReq, context => context.rightGroups?.includes(RightGroup.ADMIN) ?? false)
	static admin(response: CrowniclesPacket[]): void {
		response.push(makePacket(ExecutedRes, {}));
	}
}

describe(`requirements of ${RequirementCommands.name}`, () => {
	let players: Map<string, Player>;

	function givePlayer(values: Record<string, unknown> = {}): Player {
		const player = buildPlayer({
			keycloakId: APP_KEYCLOAK_ID, mapLinkId: CONTINENT_LINK, insideCity: false, ...values
		});
		players.set(player.keycloakId, player);
		return player;
	}

	beforeEach(() => {
		players = new Map();
		openToAll = (): Promise<void> => Promise.resolve();
		MapCache.continentMapLinks = [CONTINENT_LINK];
		vi.spyOn(Players, "getByKeycloakId").mockImplementation(keycloakId => Promise.resolve(players.get(keycloakId) ?? null));
		vi.spyOn(Players, "getOrRegister").mockImplementation(keycloakId => Promise.resolve(givePlayer({
			keycloakId, effectId: Effect.NOT_STARTED.id
		})));
		vi.spyOn(Player, "update").mockResolvedValue([1]);
	});

	afterEach(() => {
		BlockingUtils.unblockPlayer(APP_KEYCLOAK_ID, BlockingConstants.REASONS.DRINK);
		vi.restoreAllMocks();
	});

	it("runs the command for a player who meets every requirement", async () => {
		const player = givePlayer();

		expect(await dispatch(StartedOnlyReq)).toEqual([makePacket(ExecutedRes, { playerId: player.id })]);
	});

	it("does nothing for a packet naming no player", async () => {
		expect(await dispatch(OpenToAllReq, {}, {
			...APP_CONTEXT, keycloakId: undefined
		})).toEqual([]);
		expect(Players.getOrRegister).not.toHaveBeenCalled();
	});

	it("tells an unknown player to start first, without creating a character for a refused command", async () => {
		expect(await dispatch(StartedOnlyReq)).toEqual([
			makePacket(RequirementEffectPacket, {
				currentEffectId: Effect.NOT_STARTED.id, remainingTime: 0
			})
		]);
		expect(players.size).toBe(0);
	});

	it("registers an unknown player for a command open to those who have not started", async () => {
		const response = await dispatch(OpenToAllReq);

		expect(response).toEqual([makePacket(ExecutedRes, { playerId: players.get(APP_KEYCLOAK_ID)?.id })]);
	});

	it.each([
		["a banned player", { banned: true }, () => makePacket(ErrorBannedPacket, {})],
		["a player below the level", { level: REQUIRED_LEVEL - 1 }, () => makePacket(RequirementLevelPacket, { requiredLevel: REQUIRED_LEVEL })],
		["a player away from the continent", { mapLinkId: ISLAND_LINK }, () => makePacket(RequirementWherePacket, {})]
	])("refuses %s with the reason only", async (_who, values, refusal) => {
		givePlayer(values);

		expect(await dispatch(StartedOnlyReq)).toEqual([refusal()]);
	});

	it("refuses a dead player with their state", async () => {
		givePlayer({
			effectId: Effect.DEAD.id, effectEndDate: new Date(Date.now() + HOUR_MS)
		});

		expect(await dispatch(StartedOnlyReq)).toMatchObject([{ currentEffectId: Effect.DEAD.id }]);
	});

	it("refuses a player busy with another menu, unless the command accepts it", async () => {
		const player = givePlayer();
		BlockingUtils.blockPlayer(APP_KEYCLOAK_ID, BlockingConstants.REASONS.DRINK);

		expect(await dispatch(StartedOnlyReq)).toEqual([
			makePacket(BlockedPacket, {
				keycloakId: APP_KEYCLOAK_ID, reasons: [BlockingConstants.REASONS.DRINK]
			})
		]);
		expect(await dispatch(OpenToAllReq)).toEqual([makePacket(ExecutedRes, { playerId: player.id })]);
	});

	it("counts any command as activity in a city, where no travel tells the player is there", async () => {
		const longAgo = new Date(0);
		const onTheRoad = givePlayer({ lastActivityAt: longAgo });
		await dispatch(OpenToAllReq);
		expect(onTheRoad.lastActivityAt).toEqual(longAgo);

		const inCity = givePlayer({
			insideCity: true, lastActivityAt: longAgo
		});
		await dispatch(OpenToAllReq);
		expect(inCity.lastActivityAt.valueOf()).toBeGreaterThan(longAgo.valueOf());
	});

	describe("commands arriving together", () => {
		let running: string[];
		let finish: Map<string, () => void>;

		beforeEach(() => {
			running = [];
			finish = new Map();
			openToAll = async (step = ""): Promise<void> => {
				running.push(step);
				await new Promise<void>(resolve => {
					finish.set(step, resolve);
				});
			};
		});

		it("runs the ones of a player one after the other, reading the player again, without delaying another player", async () => {
			givePlayer({ id: 1 });
			givePlayer({
				id: 2, keycloakId: "other-player"
			});
			const first = dispatch(OpenToAllReq, { step: "first" });
			const second = dispatch(OpenToAllReq, { step: "second" });
			const other = dispatch(OpenToAllReq, { step: "other" }, {
				...APP_CONTEXT, keycloakId: "other-player"
			});
			await vi.waitFor(() => expect(running).toEqual(["first", "other"]));

			givePlayer({ id: 11 });
			finish.get("first")!();
			await vi.waitFor(() => expect(running).toEqual(["first", "other", "second"]));
			finish.get("second")!();
			finish.get("other")!();

			expect((await Promise.all([first, second, other])).flat()).toMatchObject([
				{ playerId: 1 },
				{ playerId: 11 },
				{ playerId: 2 }
			]);
		});

		it("does not leave the player stuck behind a command that failed", async () => {
			const player = givePlayer();
			openToAll = (step): Promise<void> => (step === "failing" ? Promise.reject(new Error("database gone")) : Promise.resolve());

			const failing = dispatch(OpenToAllReq, { step: "failing" });
			const next = dispatch(OpenToAllReq, { step: "next" });

			await expect(failing).rejects.toThrow("database gone");
			expect(await next).toEqual([makePacket(ExecutedRes, { playerId: player.id })]);
		});
	});

	it("keeps the admin commands to those who have the rights", async () => {
		expect(await dispatch(AdminReq)).toEqual([makePacket(RequirementRightPacket, {})]);
		expect(await dispatch(AdminReq, {}, {
			...APP_CONTEXT, rightGroups: [RightGroup.ADMIN]
		})).toEqual([makePacket(ExecutedRes, {})]);
	});
});
