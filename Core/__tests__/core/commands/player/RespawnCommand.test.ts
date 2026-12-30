import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import RespawnCommand from "../../../../src/commands/player/RespawnCommand";
import {
	getRespawnPreview, isFullyRecovered, respawnPlayer
} from "../../../../src/core/death/Respawn";
import {
	CommandRespawnErrorAlreadyAlive, CommandRespawnWaitPacketRes
} from "../../../../../Lib/src/packets/commands/CommandRespawnPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorRespawnData } from "../../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";

type EndCallback = (collector: unknown, response: CrowniclesPacket[]) => Promise<void>;

let endCallback: EndCallback | undefined;
let builtCollectors = 0;

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED: [] },
		WHERE: { EVERYWHERE: [] }
	}
}));
vi.mock("../../../../src/core/utils/BlockingUtils");
vi.mock("../../../../src/core/death/Respawn", () => ({
	getRespawnPreview: vi.fn(),
	isFullyRecovered: vi.fn(),
	respawnPlayer: vi.fn()
}));
vi.mock("../../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(_collector: unknown, _context: unknown, _options: unknown, callback: EndCallback) {
			endCallback = callback;
		}

		block(): this {
			return this;
		}

		build(): this {
			builtCollectors++;
			return this;
		}
	}
}));

const PREVIEW: ReactionCollectorRespawnData = {
	health: 33,
	maxHealth: 60,
	fullRecoveryAt: Date.UTC(2026, 11, 14, 18),
	lostScore: 1200,
	repairBill: 3400,
	paidMoney: 2500,
	debt: 900,
	debtErased: 0,
	debtAdded: 900
};

function deadPlayer(): never {
	return {
		keycloakId: "ghost",
		isDead: () => true
	} as never;
}

async function run(player: never, previewOnly = false): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await new RespawnCommand().execute(response, player, { previewOnly }, {} as never);
	return response;
}

async function react(type: string): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await endCallback?.({ getFirstReaction: () => ({ reaction: { type } }) }, response);
	return response;
}

describe("RespawnCommand", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		endCallback = undefined;
		builtCollectors = 0;
		vi.mocked(getRespawnPreview).mockResolvedValue(PREVIEW);
	});

	it("brings a fully rested player back immediately only when no debt is added", async () => {
		vi.mocked(isFullyRecovered).mockReturnValue(true);
		vi.mocked(getRespawnPreview).mockResolvedValueOnce({ ...PREVIEW, debtAdded: 0, debt: 0, paidMoney: 3400 });

		await run(deadPlayer());

		expect(respawnPlayer).toHaveBeenCalledOnce();
		expect(builtCollectors).toBe(0);
	});

	it.each([false, true])("does not charge a rested player on opening a debt quote or using the KO shortcut (shortcut=%s)", async shortcut => {
		vi.mocked(isFullyRecovered).mockReturnValue(true);
		if (shortcut) {
			vi.mocked(getRespawnPreview).mockResolvedValueOnce({ ...PREVIEW, debtAdded: 0, debt: 0, paidMoney: 3400 });
		}
		await run(deadPlayer(), shortcut);
		expect(builtCollectors).toBe(1);
		expect(respawnPlayer).not.toHaveBeenCalled();
	});

	it("asks first a player still resting, and brings them back only when they choose to come back now", async () => {
		vi.mocked(isFullyRecovered).mockReturnValue(false);
		const player = deadPlayer();

		await run(player);

		expect(builtCollectors).toBe(1);
		expect(respawnPlayer).not.toHaveBeenCalled();

		await react(ReactionCollectorAcceptReaction.name);

		expect(respawnPlayer).toHaveBeenCalledWith(player, expect.any(Array), PREVIEW);
	});

	it("lets the player keep resting, telling when the rest gives back the whole health", async () => {
		vi.mocked(isFullyRecovered).mockReturnValue(false);
		await run(deadPlayer());

		const response = await react(ReactionCollectorRefuseReaction.name);

		expect(respawnPlayer).not.toHaveBeenCalled();
		expect(response).toEqual([expect.objectContaining({ fullRecoveryAt: PREVIEW.fullRecoveryAt })]);
		expect(response[0]).toBeInstanceOf(CommandRespawnWaitPacketRes);
	});

	it("tells a player alive that they do not need to come back", async () => {
		const response = await run({ isDead: () => false } as never);

		expect(response[0]).toBeInstanceOf(CommandRespawnErrorAlreadyAlive);
		expect(respawnPlayer).not.toHaveBeenCalled();
	});
});
