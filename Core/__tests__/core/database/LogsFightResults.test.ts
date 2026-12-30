import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { LogsDatabase } from "../../../src/core/database/logs/LogsDatabase";
import { Players } from "../../../src/core/database/game/models/Player";
import { LogsFightsResults } from "../../../src/core/database/logs/models/LogsFightsResults";
import { AiPlayerFighter } from "../../../src/core/fights/fighter/AiPlayerFighter";
import { FightController } from "../../../src/core/fights/FightController";
import { LogsAlterations } from "../../../src/core/database/logs/models/LogsAlterations";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../../../Lib/src/types/FightAffection";
import { LOGGED_FIGHT_STARTING_STATES } from "../../../src/core/database/logs/LogsFightAffections";

const INITIATOR_LOG_ID = 11;
const DEFENDER_LOG_ID = 22;
const FIGHT_LOG_ID = 99;

/**
 * Build a finished fight, won by its initiator, between two players without any action used
 * @param friendly
 */
function buildFinishedFight(friendly: boolean, affections: {
	initiator?: FighterAffectionEffects;
	defender?: FighterAffectionEffects;
} = {}): FightController {
	const fightInitiator = {
		player: {
			id: 1, keycloakId: "initiator", score: 100, class: 2
		},
		pet: null,
		fightActionsHistory: [],
		getAffection: () => affections.initiator ?? null
	};
	const defender = Object.assign(Object.create(AiPlayerFighter.prototype), {
		player: {
			id: 2, keycloakId: "defender", score: 200, class: 3
		},
		pet: null,
		fightActionsHistory: [],
		affection: affections.defender ?? null
	});
	return {
		fightInitiator,
		friendly,
		turn: 12,
		getNonFightInitiatorFighter: () => defender,
		getWinnerFighter: () => fightInitiator,
		isADraw: () => false
	} as unknown as FightController;
}

describe("LogsDatabase.logFight", () => {
	const logs = Object.create(LogsDatabase.prototype) as LogsDatabase;

	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(LogsDatabase, "findOrCreatePlayer").mockImplementation(keycloakId => Promise.resolve({
			id: keycloakId === "initiator" ? INITIATOR_LOG_ID : DEFENDER_LOG_ID
		} as never));
		vi.spyOn(Players, "getById").mockResolvedValue({
			attackGloryPoints: 1000, defenseGloryPoints: 900
		} as never);
		vi.spyOn(LogsFightsResults, "create").mockResolvedValue({ id: FIGHT_LOG_ID } as never);
	});

	it.each([true, false])("persists the friendly flag of the fight (friendly: %s)", async friendly => {
		const fightId = await logs.logFight(buildFinishedFight(friendly));

		expect(fightId).toBe(FIGHT_LOG_ID);
		expect(LogsFightsResults.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
			fightInitiatorId: INITIATOR_LOG_ID,
			player2Id: DEFENDER_LOG_ID,
			winner: 1,
			friendly
		}));
	});

	it("logs the affection of each fighter with the outcome of its starting state, nothing without affection", async () => {
		vi.spyOn(LogsAlterations, "findOrCreate").mockImplementation(options => Promise.resolve([{
			id: (options.where as { alteration: string }).alteration === "burning" ? 5 : 8
		} as LogsAlterations, false]));

		await logs.logFight(buildFinishedFight(false, {
			initiator: {
				affectionId: "burning",
				startingState: {
					alterationId: "burned", outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED, enchantmentId: "frozenDamage1"
				},
				backgroundEffects: []
			}
		}));
		await logs.logFight(buildFinishedFight(false, {
			defender: {
				affectionId: "hurt",
				backgroundEffects: [{
					effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
				}]
			}
		}));

		expect(vi.mocked(LogsFightsResults.create).mock.calls.map(([values]) => values)).toEqual([
			expect.objectContaining({
				fightInitiatorAffectionId: 5,
				fightInitiatorStartingState: LOGGED_FIGHT_STARTING_STATES.AVOIDED,
				player2AffectionId: null,
				player2StartingState: null
			}),
			expect.objectContaining({
				fightInitiatorAffectionId: null,
				fightInitiatorStartingState: null,
				player2AffectionId: 8,
				player2StartingState: LOGGED_FIGHT_STARTING_STATES.NONE
			})
		]);
	});
});
