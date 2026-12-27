import {
	FightFighter, FightLogEntry
} from "ws-packets/src/objects/Fight";
import {
	fighterState, spokenBlow
} from "@/src/display/FightSpeech";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));

describe("a fight for a screen reader", () => {
	it("tells the energy, the breath and the state of a fighter", () => {
		expect(fighterState({
			isSelf: true,
			alteration: "outOfBreath",
			stats: {
				power: 21, maxEnergy: 998, attack: 1, defense: 1, speed: 1, breath: 5, maxBreath: 12, breathRegen: 3
			}
		} as FightFighter)).toBe("Énergie 21 / 998 · Souffle 5 / 12 · Essoufflé · Doit reprendre son souffle");
	});

	it("tells who strikes and who loses how much", () => {
		expect(spokenBlow({
			sequence: 1,
			entry: {
				fightId: "speech", fighter: { isSelf: false }, fightActionId: "simpleAttack", status: "normal", fightActionEffectDealt: { damages: 23 }
			} as FightLogEntry
		}, "Aster")).toBe("Aster : Attaque simple · Vous −23 Énergie");
	});
});
