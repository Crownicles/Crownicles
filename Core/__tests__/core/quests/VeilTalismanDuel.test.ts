import {
	beforeEach, describe, expect, it, vi
} from "vitest";

const doubles = vi.hoisted(() => ({
	fights: [] as {
		fighters: {
			fighter1: { options: { imposedAffection?: { id: string } }; player: unknown; loadStats: ReturnType<typeof vi.fn> };
			fighter2: { level: number; monster: { id: string } };
		};
		options: { overtimeBehavior: unknown };
		endCallback: (fight: unknown, response: unknown[]) => Promise<void>;
		startFight: ReturnType<typeof vi.fn>;
	}[]
}));

vi.mock("../../../src/core/fights/FightController", () => ({
	FightController: class {
		endCallback?: unknown;

		readonly startFight = vi.fn().mockResolvedValue(undefined);

		constructor(public fighters: unknown, public options: unknown) {
			doubles.fights.push(this as never);
		}

		setEndCallback(callback: unknown): void {
			this.endCallback = callback;
		}
	}
}));

vi.mock("../../../src/core/fights/fighter/PlayerFighter", () => ({
	PlayerFighter: class {
		readonly loadStats = vi.fn().mockResolvedValue(undefined);

		constructor(public player: unknown, public classData: unknown, public options: unknown) {}
	}
}));

vi.mock("../../../src/core/quests/Quests", () => ({ notifyQuestStepCompleted: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", async () => ({
	withLockedPlayerAndMissionsSafe: (await import("../smallEvents/SmallEventHarness")).lockedPlayerPassthrough
}));

import {
	endDuel, getDuelObstacle, offerDuel
} from "../../../src/core/quests/VeilTalismanDuel";
import { PlayerFighter } from "../../../src/core/fights/fighter/PlayerFighter";
import { RivalFighter } from "../../../src/core/fights/fighter/RivalFighter";
import { FightOvertimeBehavior } from "../../../src/core/fights/FightOvertimeBehavior";
import { Players } from "../../../src/core/database/game/models/Player";
import { PlayerTalismansManager } from "../../../src/core/database/game/models/PlayerTalismans";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import {
	QUEST_IDS, QuestConstants
} from "../../../../Lib/src/constants/QuestConstants";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";
import { AlterationConstants } from "../../../../Lib/src/constants/AlterationConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES } from "../../../../Lib/src/types/FightAffection";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ARENA_VETERAN_DUEL_OUTCOMES, ARENA_VETERAN_INTERACTIONS, SmallEventArenaVeteranDuelPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import {
	afflict, asPlayer, createTestPlayer, endWithoutReaction, isBlocked, packetsOf, reactWith, runSmallEvent, SmallEventRun, TestPlayer, useSmallEventHarness
} from "../smallEvents/SmallEventHarness";

const STEPS = QuestConstants.STEPS[QUEST_IDS.VEIL_TALISMAN];

type DuelPlayer = TestPlayer & {
	hasEnoughEnergyToFight: ReturnType<typeof vi.fn>;
	getCumulativeEnergy: ReturnType<typeof vi.fn>;
	getMaxCumulativeEnergy: ReturnType<typeof vi.fn>;
	affectionRemainingTime: ReturnType<typeof vi.fn>;
};

function outcomes(response: CrowniclesPacket[]): string[] {
	return packetsOf(response, SmallEventArenaVeteranDuelPacket).map(({ outcome }) => outcome);
}

describe("duel of the veil talisman", () => {
	useSmallEventHarness();
	let player: DuelPlayer;
	let talismans: {
		veilQuestStep: number; veilQuestStepDate: Date | null; hasVeilTalisman: boolean; save: ReturnType<typeof vi.fn>;
	};

	function offer(rivalIntroduced = false): Promise<SmallEventRun> {
		return runSmallEvent({
			canBeExecuted: () => true,
			executeSmallEvent: (locked, execution) => offerDuel(locked, execution, rivalIntroduced)
		}, player);
	}

	beforeEach(() => {
		doubles.fights.length = 0;
		player = Object.assign(createTestPlayer({ level: 72 }), {
			hasEnoughEnergyToFight: vi.fn().mockReturnValue(true),
			getCumulativeEnergy: vi.fn().mockReturnValue(300),
			getMaxCumulativeEnergy: vi.fn().mockReturnValue(500),
			affectionRemainingTime: vi.fn().mockReturnValue(1)
		});
		talismans = {
			veilQuestStep: STEPS.indexOf("duel"), veilQuestStepDate: new Date(), hasVeilTalisman: false, save: vi.fn().mockResolvedValue(undefined)
		};
		vi.spyOn(PlayerTalismansManager, "getOfPlayer").mockResolvedValue(talismans as never);
		vi.spyOn(Players, "getById").mockResolvedValue(asPlayer(player));
	});

	it("waits for a frightened or exhausted player", () => {
		expect(getDuelObstacle(asPlayer(player), {} as never)).toBeNull();
		player.hasEnoughEnergyToFight.mockReturnValue(false);
		expect(getDuelObstacle(asPlayer(player), {} as never)).toBe(ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED);
		afflict(player, Effect.SCARED);
		expect(getDuelObstacle(asPlayer(player), {} as never)).toBe(ARENA_VETERAN_INTERACTIONS.DUEL_FEAR);
	});

	it("shows the rival, at the level of the player, and the energy left", async () => {
		const run = await offer();
		expect(run.collector?.creationPacket.data.data).toEqual({
			monsterId: VeilTalismanConstants.RIVAL_MONSTER_ID,
			monsterLevel: 72,
			energy: {
				current: 300, max: 500
			},
			affection: {
				affectionId: Effect.INJURED.id,
				startingState: {
					alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.BLEEDING, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
				},
				backgroundEffects: [{
					effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: AlterationConstants.FRAGILE_FIGHT_DAMAGE_TAKEN_MULTIPLIER
				}]
			},
			rivalIntroduced: false,
			alreadyWounded: false
		});
		expect(isBlocked(player)).toBe(true);
	});

	it("tells when the rival was already introduced", async () => {
		const run = await offer(true);
		expect(run.collector?.creationPacket.data.data).toMatchObject({ rivalIntroduced: true });
	});

	it.each([
		[Effect.HURT, true],
		[Effect.INJURED, true],
		[Effect.INFECTED_WOUND, true],
		[Effect.SICK, false],
		[Effect.TIRED, false]
	])("tells whether the player is already wounded: $id", async (affection, alreadyWounded) => {
		afflict(player, affection);
		const run = await offer();
		expect(run.collector?.creationPacket.data.data).toMatchObject({ alreadyWounded });
	});

	it("does nothing when the player refuses or does not answer", async () => {
		expect(outcomes(await reactWith(await offer(), ReactionCollectorRefuseReaction))).toEqual([ARENA_VETERAN_DUEL_OUTCOMES.REFUSED]);
		expect(outcomes(await endWithoutReaction(await offer()))).toEqual([ARENA_VETERAN_DUEL_OUTCOMES.REFUSED]);
		expect(doubles.fights).toHaveLength(0);
		expect(BlockingUtils.isPlayerBlocked(player.keycloakId)).toBe(false);
		expect(talismans.save).not.toHaveBeenCalled();
	});

	it("is fought seriously injured, whatever the affection of the player", async () => {
		await reactWith(await offer(), ReactionCollectorAcceptReaction);
		const [fight] = doubles.fights;
		expect(fight.fighters.fighter1.options).toEqual({ imposedAffection: Effect.INJURED });
		expect(fight.fighters.fighter1.loadStats).toHaveBeenCalledWith(true);
		expect([fight.fighters.fighter2.level, fight.fighters.fighter2.monster.id]).toEqual([72, VeilTalismanConstants.RIVAL_MONSTER_ID]);
		expect(fight.fighters.fighter2).toBeInstanceOf(RivalFighter);
		expect(fight.options.overtimeBehavior).toBe(FightOvertimeBehavior.INCREASE_DAMAGE_PVE);
		expect(fight.startFight).toHaveBeenCalledOnce();
	});

	it("keeps the player blocked until the fight is ready, and frees them when it cannot be prepared", async () => {
		let blockedWhilePreparing = false;
		vi.spyOn(Players, "getById").mockImplementation(() => {
			blockedWhilePreparing = isBlocked(player);
			return Promise.resolve(asPlayer(player));
		});
		await reactWith(await offer(), ReactionCollectorAcceptReaction);
		expect([blockedWhilePreparing, isBlocked(player)]).toEqual([true, false]);

		player.class = -1;
		await expect(reactWith(await offer(), ReactionCollectorAcceptReaction)).rejects.toThrow("Unknown class");
		expect(isBlocked(player)).toBe(false);
	});

	it.each([
		["won", { isADraw: () => false, getWinnerFighter: () => new PlayerFighter({} as never, {} as never) }, true],
		["a draw", { isADraw: () => true, getWinnerFighter: () => null }, true],
		["lost", { isADraw: () => false, getWinnerFighter: () => ({}) }, false]
	])("gives the talisman unless it is lost: %s", async (_name, endedFight, given) => {
		await reactWith(await offer(), ReactionCollectorAcceptReaction);
		const response: CrowniclesPacket[] = [];
		await doubles.fights[0].endCallback(endedFight, response);
		expect(outcomes(response)).toEqual([given ? ARENA_VETERAN_DUEL_OUTCOMES.WON : ARENA_VETERAN_DUEL_OUTCOMES.LOST]);
		expect([talismans.hasVeilTalisman, talismans.veilQuestStep]).toEqual(given ? [true, STEPS.length] : [false, STEPS.indexOf("duel")]);
	});

	it("gives the talisman only once", async () => {
		const response: CrowniclesPacket[] = [];
		await endDuel(asPlayer(player), true, response);
		await endDuel(asPlayer(player), true, response);
		expect(outcomes(response)).toEqual([ARENA_VETERAN_DUEL_OUTCOMES.WON]);
		expect(talismans.save).toHaveBeenCalledOnce();
	});
});
