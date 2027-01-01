import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import type { EndCallback } from "../../../src/core/utils/ReactionsCollector";

const collectors = vi.hoisted(() => ({ endCallbacks: [] as unknown[] }));

vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		public constructor(_collector: unknown, _context: unknown, _options: unknown, endCallback: unknown) {
			collectors.endCallbacks.push(endCallback);
		}

		public build(): object {
			return {};
		}
	}
}));

import { FightView } from "../../../src/core/fights/FightView";
import type { FightController } from "../../../src/core/fights/FightController";
import { PlayerFighter } from "../../../src/core/fights/fighter/PlayerFighter";
import { MonsterFighter } from "../../../src/core/fights/fighter/MonsterFighter";
import type { FightAction } from "../../../src/data/FightAction";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandFightEndOfFightPacket } from "../../../../Lib/src/packets/fights/EndOfFightPacket";

type Turn = {
	player: PlayerFighter;
	answer: (reaction: object | null) => Promise<CommandFightEndOfFightPacket>;
};

/** A turn of the player against a monster; the fight ends right after the answer, on the player's defeat. */
function playerTurn(): Turn {
	const player = Object.assign(Object.create(PlayerFighter.prototype) as PlayerFighter, {
		player: { keycloakId: "player" },
		stats: {
			energy: 120, maxEnergy: 200
		},
		outOfTime: false
	});
	const monster = Object.assign(Object.create(MonsterFighter.prototype) as MonsterFighter, {
		monster: { id: "goblin" },
		stats: {
			energy: 80, maxEnergy: 90
		}
	});
	const response: CrowniclesPacket[] = [];
	const controller = {
		id: "fight",
		turn: 4,
		isSilentMode: (): boolean => false,
		getDefendingFighter: () => monster
	} as unknown as FightController;
	const view = new FightView({} as PacketContext, controller);
	const lose = (): Promise<void> => {
		view.outroFight(response, player, monster, false);
		return Promise.resolve();
	};
	Object.assign(controller, {
		endFight: lose, executeFightAction: lose
	});
	view.displayFightActionMenu(response, player, new Map<string, FightAction>());
	return {
		player,
		answer: async (reaction): Promise<CommandFightEndOfFightPacket> => {
			const end = collectors.endCallbacks[0] as EndCallback;
			await end({ getFirstReaction: () => reaction } as never, response);
			return response.find((packet): packet is CommandFightEndOfFightPacket => packet instanceof CommandFightEndOfFightPacket)!;
		}
	};
}

describe("a fight turn left without an answer", () => {
	beforeEach(() => {
		collectors.endCallbacks.length = 0;
	});

	it("loses the fight, and the end of the fight says the time ran out", async () => {
		const {
			player, answer
		} = playerTurn();
		const packet = await answer(null);

		expect(player.isDead()).toBe(true);
		expect(packet.looser).toEqual({
			keycloakId: "player", monsterId: undefined, finalEnergy: 0, maxEnergy: 200, outOfTime: true
		});
	});

	it("does not blame the time for a defeat after an action", async () => {
		const packet = await playerTurn()
			.answer({ reaction: { data: { id: "simpleAttack" } } });

		expect(packet.looser).not.toHaveProperty("outOfTime");
	});
});
