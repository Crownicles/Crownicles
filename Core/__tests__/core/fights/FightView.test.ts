import {
	describe, expect, it
} from "vitest";
import { FightView } from "../../../src/core/fights/FightView";
import { FightController } from "../../../src/core/fights/FightController";
import { MonsterFighter } from "../../../src/core/fights/fighter/MonsterFighter";
import { PlayerFighter } from "../../../src/core/fights/fighter/PlayerFighter";
import { AiPlayerFighter } from "../../../src/core/fights/fighter/AiPlayerFighter";
import { CommandFightIntroduceFightersPacket } from "../../../../Lib/src/packets/fights/FightIntroductionPacket";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandFightHistoryItemPacket } from "../../../../Lib/src/packets/fights/FightHistoryItemPacket";
import {
	FightActionResult, FightStatBuffed
} from "../../../../Lib/src/types/FightActionResult";
import { FightStatModifierOperation } from "../../../../Lib/src/types/FightStatModifierOperation";
import { FightActionStatus } from "../../../../Lib/src/types/FightActionStatus";
import { FightAlterationState } from "../../../../Lib/src/types/FightAlterationResult";
import { PetAssistanceState } from "../../../../Lib/src/types/PetAssistanceResult";
import type { FightAction } from "../../../src/data/FightAction";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../../../Lib/src/types/FightAffection";
import { CommandFightStatusPacket } from "../../../../Lib/src/packets/fights/FightStatusPacket";
import type { Fighter } from "../../../src/core/fights/fighter/Fighter";

const ownedPet = { typeId: 1 };

const FIGHT_STATS = {
	level: 20,
	getEnergy: (): number => 100,
	getMaxEnergy: (): number => 200,
	getAttack: (): number => 50,
	getDefense: (): number => 40,
	getSpeed: (): number => 30,
	getBreath: (): number => 2,
	getMaxBreath: (): number => 6,
	getRegenBreath: (): number => 2
};

function buildPlayerFighter<T extends PlayerFighter | AiPlayerFighter>(keycloakId: string, withPet: boolean, affection: FighterAffectionEffects | null = null): T {
	return {
		...FIGHT_STATS,
		getDisplayedGloryPoints: (): number => 1000,
		player: { keycloakId },
		availableFightActions: new Map([["simpleAttack", { breath: 2 }], ["heavyAttack", { breath: 5 }]]),
		pet: withPet ? { asOwnedPet: (): unknown => ownedPet } : undefined,
		getAffection: (): FighterAffectionEffects | null => affection
	} as unknown as T;
}

function buildMonsterFighter(): MonsterFighter {
	return Object.assign(Object.create(MonsterFighter.prototype) as MonsterFighter, {
		...FIGHT_STATS,
		monster: { id: "goblin" },
		availableFightActions: new Map([["bite", { breath: 1 }]]),
		affection: null
	});
}

const BURNING_SET: FighterAffectionEffects = {
	affectionId: "burning",
	startingState: {
		alterationId: "burned", outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
	},
	backgroundEffects: []
};

const HURT: FighterAffectionEffects = {
	affectionId: "hurt",
	backgroundEffects: [{
		effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
	}]
};

const SICK: FighterAffectionEffects = {
	affectionId: "sick",
	backgroundEffects: [{
		effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
	}]
};

const LOST: FighterAffectionEffects = {
	affectionId: "lost",
	backgroundEffects: []
};

function introduce(controller: Partial<FightController>, opponent: MonsterFighter | AiPlayerFighter, initiatorHasPet = false): CommandFightIntroduceFightersPacket {
	const response: CommandFightIntroduceFightersPacket[] = [];
	new FightView({} as PacketContext, {
		id: "fight", friendly: false, ...controller
	} as FightController)
		.introduceFight(response, buildPlayerFighter<PlayerFighter>("initiator", initiatorHasPet), opponent);
	return response[0];
}

describe("FightView.introduceFight", () => {
	it("introduces a monster opponent with the breath cost of every action", () => {
		const packet = introduce({}, buildMonsterFighter(), true);

		expect(packet).toMatchObject({
			fightId: "fight",
			fightInitiatorKeycloakId: "initiator",
			fightOpponentMonsterId: "goblin",
			fightInitiatorActions: [["simpleAttack", 2], ["heavyAttack", 5]],
			fightOpponentActions: [["bite", 1]],
			fightInitiatorPet: ownedPet,
			friendly: false
		});
		expect(packet.fightOpponentKeycloakId).toBeUndefined();
		expect(packet.fightOpponentPet).toBeUndefined();
		expect(packet.levelCap).toBeUndefined();
	});

	it("introduces a player opponent with its pet and the friendly fight level cap", () => {
		const packet = introduce({
			friendly: true, levelCap: 100
		}, buildPlayerFighter<AiPlayerFighter>("opponent", true));

		expect(packet).toMatchObject({
			fightOpponentKeycloakId: "opponent",
			fightOpponentPet: ownedPet,
			friendly: true,
			levelCap: 100
		});
		expect(packet.fightOpponentMonsterId).toBeUndefined();
		expect(packet.fightInitiatorPet).toBeUndefined();
	});
});

describe("FightView.addActionToHistory", () => {
	function historyOf(result: Parameters<FightView["addActionToHistory"]>[3]): CommandFightHistoryItemPacket {
		const response: CommandFightHistoryItemPacket[] = [];
		new FightView({} as PacketContext, {
			id: "fight", isSilentMode: (): boolean => false, getPlayingFighter: () => null, getDefendingFighter: () => null, getOpponentOf: () => buildPlayerFighter("initiator", false)
		} as unknown as FightController)
			.addActionToHistory(response, buildMonsterFighter(), { id: "summonAttack" } as FightAction, result);
		return response[0];
	}

	it("tells how many allies a monster summoned to attack", () => {
		const packet = historyOf({
			attackStatus: FightActionStatus.NORMAL,
			damages: 120,
			buffs: [{
				selfTarget: true, stat: FightStatBuffed.SUMMON, value: 7, operator: FightStatModifierOperation.MULTIPLIER
			}]
		});

		expect(packet.fightActionEffectDealt).toMatchObject({
			damages: 120, summoning: 7
		});
	});

	it("splits the stat changes, alterations and damages between the fighter and its opponent", () => {
		const packet = historyOf({
			attackStatus: FightActionStatus.CRITICAL,
			damages: 80,
			buffs: [
				{
					selfTarget: false, stat: FightStatBuffed.ATTACK, value: 0.8, operator: FightStatModifierOperation.MULTIPLIER
				},
				{
					selfTarget: false, stat: FightStatBuffed.BREATH, value: -2, operator: FightStatModifierOperation.ADDITION
				},
				{
					selfTarget: true, stat: FightStatBuffed.DEFENSE, value: 1.3, operator: FightStatModifierOperation.MULTIPLIER
				},
				{
					selfTarget: true, stat: FightStatBuffed.ENERGY, value: 25, operator: FightStatModifierOperation.ADDITION
				},
				{
					selfTarget: true, stat: FightStatBuffed.DAMAGE, value: 15, operator: FightStatModifierOperation.ADDITION
				},
				{
					selfTarget: false, stat: FightStatBuffed.SPEED, value: 10, operator: FightStatModifierOperation.ADDITION
				}
			],
			alterations: [{
				selfTarget: false, alteration: "poisoned"
			}, {
				selfTarget: true, alteration: "full"
			}]
		});

		expect(packet).toMatchObject({
			fightActionId: "summonAttack",
			monsterId: "goblin",
			status: FightActionStatus.CRITICAL,
			customMessage: false,
			fightActionEffectDealt: {
				attack: -20, breath: -2, newAlteration: "poisoned", damages: 80
			},
			fightActionEffectReceived: {
				defense: 30, energy: 25, newAlteration: "full", damages: 15
			}
		});
		// An added speed is not displayed as a change in %
		expect(packet.fightActionEffectDealt?.speed).toBeUndefined();
		expect(packet.usedFightActionId).toBeUndefined();
	});

	it("describes the action actually used when another one was selected", () => {
		const packet = historyOf({
			attackStatus: FightActionStatus.NORMAL,
			damages: 0,
			usedAction: {
				id: "simpleAttack",
				result: {
					attackStatus: FightActionStatus.MISSED, damages: 5
				}
			}
		} as FightActionResult);

		expect(packet).toMatchObject({
			fightActionId: "summonAttack",
			usedFightActionId: "simpleAttack",
			status: FightActionStatus.MISSED,
			fightActionEffectDealt: { damages: 5 }
		});
	});

	it("reports the state of an alteration with its speed change", () => {
		const packet = historyOf({
			state: FightAlterationState.ACTIVE,
			buffs: [{
				selfTarget: true, stat: FightStatBuffed.SPEED, value: 0.5, operator: FightStatModifierOperation.MULTIPLIER
			}]
		});

		expect(packet.status).toBe(FightAlterationState.ACTIVE);
		expect(packet.fightActionEffectReceived?.speed).toBe(-50);
		expect(packet.pet).toBeUndefined();
	});

	it("shows the pet of a player whose action is a pet assistance, and only then", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const view = new FightView({} as PacketContext, {
			id: "fight", isSilentMode: (): boolean => false, getPlayingFighter: () => null, getDefendingFighter: () => null, getOpponentOf: () => buildMonsterFighter()
		} as unknown as FightController);
		const player = buildPlayerFighter<PlayerFighter>("initiator", true);

		view.addActionToHistory(response, player, { id: "petAssistance" } as FightAction, {
			assistanceStatus: PetAssistanceState.SUCCESS, damages: 10
		});
		view.addActionToHistory(response, player, { id: "simpleAttack" } as FightAction, {
			attackStatus: FightActionStatus.NORMAL, damages: 10
		});

		expect(response.map(packet => [packet.fighterKeycloakId, packet.status, packet.pet])).toEqual([
			["initiator", PetAssistanceState.SUCCESS, ownedPet],
			["initiator", FightActionStatus.NORMAL, undefined]
		]);
	});

	it("tells no summoning for an attack without summoned allies", () => {
		const packet = historyOf({
			attackStatus: FightActionStatus.NORMAL, damages: 40
		});

		expect(packet.fightActionEffectDealt?.summoning).toBeUndefined();
	});
});

describe("FightView affections", () => {
	function viewOf(fighters: { playing: Fighter; defending: Fighter }, silent = false): FightView {
		return new FightView({} as PacketContext, {
			id: "fight",
			turn: 1,
			isSilentMode: (): boolean => silent,
			getPlayingFighter: () => fighters.playing,
			getDefendingFighter: () => fighters.defending,
			getOpponentOf: (fighter: Fighter) => (fighter === fighters.playing ? fighters.defending : fighters.playing)
		} as unknown as FightController);
	}

	it("introduces the affection of each fighter doing something in the fight, the defender included", () => {
		const response: CommandFightIntroduceFightersPacket[] = [];
		new FightView({} as PacketContext, {
			id: "fight", friendly: false
		} as FightController)
			.introduceFight(response, buildPlayerFighter<PlayerFighter>("initiator", false, BURNING_SET), buildPlayerFighter<AiPlayerFighter>("defender", false, HURT));

		expect(response[0].fightInitiatorAffection).toEqual(BURNING_SET);
		expect(response[0].fightOpponentAffection).toEqual(HURT);
	});

	it("does not introduce an affection doing nothing in the fight", () => {
		const response: CommandFightIntroduceFightersPacket[] = [];
		new FightView({} as PacketContext, {
			id: "fight", friendly: false
		} as FightController)
			.introduceFight(response, buildPlayerFighter<PlayerFighter>("initiator", false, LOST), buildMonsterFighter());

		expect(response[0].fightInitiatorAffection).toBeUndefined();
		expect(response[0].fightOpponentAffection).toBeUndefined();
	});

	it("tells the state of a fighter in the status of the turn, and none for a fighter without one", () => {
		const response: CommandFightStatusPacket[] = [];
		const frozen = Object.assign(buildPlayerFighter<PlayerFighter>("initiator", false), { alteration: { id: "frozen" } });

		viewOf({
			playing: frozen, defending: buildMonsterFighter()
		}).displayFightStatus(response);

		expect(response[0].activeFighter.alteration).toBe("frozen");
		expect(response[0].defendingFighter).not.toHaveProperty("alteration");
	});

	it("marks the stats an affection modifies in the status of the turn", () => {
		const response: CommandFightStatusPacket[] = [];
		const drunk = buildPlayerFighter<PlayerFighter>("initiator", false, {
			affectionId: "drunk",
			backgroundEffects: [
				{
					effect: FIGHT_BACKGROUND_EFFECTS.ATTACK, multiplier: 1.05
				},
				{
					effect: FIGHT_BACKGROUND_EFFECTS.DEFENSE, multiplier: 0.7
				}
			]
		});
		const monster = buildMonsterFighter();

		viewOf({
			playing: drunk, defending: monster
		}).displayFightStatus(response);

		expect(response[0].activeFighter).toMatchObject({
			keycloakId: "initiator",
			stats: {
				attack: 50, defense: 40, speed: 30
			},
			affectedStats: {
				affectionId: "drunk", stats: ["attack", "defense"]
			}
		});
		expect(response[0].defendingFighter.monsterId).toBe("goblin");
		expect(response[0].defendingFighter.affectedStats).toBeUndefined();
	});

	it("tells the part of a fragile affection in the damages dealt to the fighter taking them", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const attacker = buildPlayerFighter<PlayerFighter>("initiator", false);
		const hurt = buildPlayerFighter<AiPlayerFighter>("defender", false, HURT);

		viewOf({
			playing: attacker, defending: hurt
		}).addActionToHistory(response, attacker, { id: "simpleAttack" } as FightAction, {
			attackStatus: FightActionStatus.NORMAL, damages: 50
		});

		expect(response[0].affectionShares).toEqual({
			damages: {
				affectionId: "hurt", multiplier: 1.25
			}
		});
	});

	it("tells the part of a fragile affection in the damages of an alteration the fighter suffers", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const hurt = buildPlayerFighter<PlayerFighter>("initiator", false, HURT);
		const opponent = buildPlayerFighter<AiPlayerFighter>("defender", false);

		viewOf({
			playing: hurt, defending: opponent
		}).addActionToHistory(response, hurt, { id: "burned" } as FightAction, {
			state: FightAlterationState.ACTIVE, damages: 20
		});

		expect(response[0].affectionShares?.damages?.affectionId).toBe("hurt");
	});

	it("tells the part of the affection in the heals of each fighter", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const sick = buildPlayerFighter<PlayerFighter>("initiator", false, SICK);
		const sickOpponent = buildPlayerFighter<AiPlayerFighter>("defender", false, SICK);

		viewOf({
			playing: sick, defending: sickOpponent
		}).addActionToHistory(response, sick, { id: "healEveryone" } as FightAction, {
			assistanceStatus: PetAssistanceState.SUCCESS,
			buffs: [
				{
					selfTarget: true, stat: FightStatBuffed.ENERGY, value: 10, operator: FightStatModifierOperation.ADDITION
				},
				{
					selfTarget: false, stat: FightStatBuffed.ENERGY, value: 12, operator: FightStatModifierOperation.ADDITION
				}
			]
		});

		expect(response[0].affectionShares).toEqual({
			energy: {
				affectionId: "sick", multiplier: 0.5
			},
			opponentEnergy: {
				affectionId: "sick", multiplier: 0.5
			}
		});
	});

	it("tells no part of an affection that does not change the values of the action", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const sick = buildPlayerFighter<PlayerFighter>("initiator", false, SICK);
		const hurt = buildPlayerFighter<AiPlayerFighter>("defender", false, HURT);

		viewOf({
			playing: sick, defending: hurt
		}).addActionToHistory(response, sick, { id: "protection" } as FightAction, {
			attackStatus: FightActionStatus.NORMAL
		});

		expect(response[0].affectionShares).toBeUndefined();
	});

	it("tells the starting state an affection gives, before the first turn", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const burning = buildPlayerFighter<PlayerFighter>("initiator", false, BURNING_SET);
		const view = viewOf({
			playing: burning, defending: buildMonsterFighter()
		});

		view.addAffectionStartingStateToHistory(response, burning);
		view.addAffectionStartingStateToHistory(response, buildMonsterFighter());
		view.addAffectionStartingStateToHistory(response, buildPlayerFighter<AiPlayerFighter>("defender", false, HURT));

		expect(response).toHaveLength(1);
		expect(response[0]).toMatchObject({
			fightId: "fight",
			fighterKeycloakId: "initiator",
			fightActionId: "burned",
			affectionStartingState: {
				affectionId: "burning", startingState: BURNING_SET.startingState
			}
		});
	});

	it("tells no starting state in a silent fight", () => {
		const response: CommandFightHistoryItemPacket[] = [];
		const burning = buildPlayerFighter<PlayerFighter>("initiator", false, BURNING_SET);

		viewOf({
			playing: burning, defending: buildMonsterFighter()
		}, true).addAffectionStartingStateToHistory(response, burning);

		expect(response).toEqual([]);
	});
});
