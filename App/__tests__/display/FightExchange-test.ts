import { FightLogRecord } from "@/src/store/FightStore";
import { FightLogEntry } from "ws-packets/src/objects/Fight";
import {
	fightBlow, fightExchanges, fightVictim
} from "@/src/display/FightExchange";
import { fightConsequences } from "@/src/display/Fight";
import { fightCue } from "@/src/display/FightMotion";

jest.mock("@/src/translations/i18n", () => ({ i18n: {
	t: (key: string): string => key, tArray: (key: string): string[] => [key]
} }));

function record(entry: Partial<FightLogEntry>, powers?: {
	before: number; after: number;
}): FightLogRecord {
	const fighter = (isSelf: boolean, power: number): NonNullable<FightLogRecord["before"]>["activeFighter"] => ({
		isSelf,
		stats: {
			power, maxEnergy: 100, attack: 1, defense: 1, speed: 1, breath: 1, maxBreath: 1, breathRegen: 1
		}
	});
	const status = (power: number): NonNullable<FightLogRecord["before"]> => ({
		fightId: "exchange", numberOfTurn: 1, maxNumberOfTurn: 26, activeFighter: fighter(true, 50), defendingFighter: fighter(false, power)
	});
	return {
		sequence: 1,
		...powers
			? {
				before: status(powers.before), after: status(powers.after)
			}
			: {},
		entry: {
			fightId: "exchange", fighter: { isSelf: true }, fightActionId: "simpleAttack", status: "normal", ...entry
		}
	};
}

describe("what a blow is told as", () => {
	it("writes the energy a heal gives back on the side of whoever is healed, and rings nobody", () => {
		const heal = record({
			fightActionId: "benediction", fightActionEffectReceived: { energy: 60 }
		});
		expect(fightBlow(heal)).toMatchObject({
			side: "self",
			figure: {
				side: "self", amount: 60, gain: true
			},
			emphasis: null
		});
		expect(fightVictim(fightCue(heal.entry))).toBeNull();
	});
	it("tells a miss with its sentence, with no number nor word on top", () => {
		expect(fightBlow(record({ status: "missed" }))).toMatchObject({
			figure: null, story: "Commands:fight.actions.attacksResults.missed.0", outcome: null
		});
	});
	it.each([
		{
			entry: {
				fightActionId: "paralyzed", status: "new"
			},
			told: /story\.sentence$/u
		},
		{
			entry: {
				fightActionId: "poisoned", status: "stop"
			},
			told: /story\.sentence$/u
		},
		{
			entry: { status: "charging" }, told: /charging/u
		}
	])("keeps the sentence of a quieter fight when nothing else tells what happens ($entry.status)", ({
		entry, told
	}) => {
		const {
			story, outcome
		} = fightBlow(record(entry), false);
		expect(story).toMatch(told);
		expect(outcome).toBeNull();
	});
	it("drops the sentence of a quieter fight when a number, an effect or a word says enough", () => {
		expect(fightBlow(record({
			fightActionId: "poisoned", status: "active", fightActionEffectDealt: { damages: 17 }
		}), false).story).toBeNull();
		expect(fightBlow(record({ status: "missed" }), false)).toMatchObject({
			story: null, outcome: "app:battle.missed"
		});
	});
	it("names the fighter a pet or a state acts on, never the one who attacks", () => {
		expect(fightBlow(record({
			fightActionId: "claws",
			status: "success",
			pet: {
				typeId: 3, sex: "m", nickname: "Rex", rarity: 1, loveLevel: 3, force: 10, feedDelay: 0, iridescent: false
			}
		})).story).toBe("app:battle.story.sentence");
		expect(fightBlow(record({
			fightActionId: "cursed", status: "active"
		})).story).toBe("app:battle.story.sentence");
		expect(fightBlow(record({ status: "critical" })).story).toMatch(/attacksResults\.critical/u);
	});
	it("tells a plain hit with its name alone", () => {
		expect(fightBlow(record({ fightActionEffectDealt: { damages: 23 } })).story).toBeNull();
	});
	it("does not call missed an attack that merely went badly", () => {
		const weak = record({
			status: "missed", fightActionEffectDealt: { damages: 23 }
		});
		expect(fightBlow(weak)).toMatchObject({
			figure: { amount: 23 }, outcome: null
		});
		expect(fightCue(weak.entry).missed).toBe(false);
	});
	it("tells the damage of a state as suffered by the player who bears it", () => {
		const damageOf = (isSelf: boolean): string | undefined => fightConsequences(record({
			fighter: { isSelf }, fightActionId: "cursed", status: "stop", fightActionEffectDealt: { damages: 244 }
		}).entry)[0]?.text;
		expect(damageOf(true)).toBe("commands:fight.actions.fightActionEffects.self.damages");
		expect(damageOf(false)).toBe("commands:fight.actions.fightActionEffects.self.damages");
	});
	it.each([
		{
			case: "the wolf quickens itself", isSelf: false, received: { speed: 20 }, told: "commands:fight.actions.fightActionEffects.self.speed"
		},
		{
			case: "the wolf slows the player down", isSelf: false, dealt: { speed: -20 }, told: "app:battle.yours.speed"
		},
		{
			case: "the player quickens themself", isSelf: true, received: { speed: 20 }, told: "commands:fight.actions.fightActionEffects.self.speed"
		},
		{
			case: "the player slows the wolf down", isSelf: true, dealt: { speed: -20 }, told: "commands:fight.actions.fightActionEffects.opponent.speed"
		},
		{
			case: "the wolf is hurt by its own blow", isSelf: false, dealt: { reflectedDamages: 12 }, told: "commands:fight.actions.fightActionEffects.self.reflectedDamages"
		},
		{
			case: "the wolf hurts the player", isSelf: false, dealt: { damages: 12 }, told: "commands:fight.actions.fightActionEffects.opponent.damages"
		},
		{
			case: "the wolf curses the player", isSelf: false, dealt: { newAlteration: "cursed" }, told: "commands:fight.actions.fightActionEffects.self.newAlteration"
		}
	])("never leaves a doubt on whom an effect touches when $case", ({
		isSelf, received, dealt, told
	}) => {
		const { entry } = record({
			fighter: { isSelf }, ...received ? { fightActionEffectReceived: received } : {}, ...dealt ? { fightActionEffectDealt: dealt } : {}
		});
		expect(fightConsequences(entry).map(({ text }) => text)).toEqual([told]);
	});
	it.each([
		{
			bearer: "the player", isSelf: true
		},
		{
			bearer: "the opponent", isSelf: false
		}
	])("tells the breath $bearer loses under water as their own, although Core lists it as dealt", ({ isSelf }) => {
		const { entry } = record({
			fighter: { isSelf }, fightActionId: "submerged", status: "active", fightActionEffectDealt: { breath: -2 }
		});
		expect(fightConsequences(entry)[0].text).toBe("commands:fight.actions.fightActionEffects.self.breath");
	});
	it("tells what a state takes as dealt, in the bubble of the fighter across", () => {
		const { entry } = record({
			fighter: { isSelf: false }, fightActionId: "poisoned", status: "active", fightActionEffectDealt: { damages: 17 }
		});
		expect(fightConsequences(entry, true)[0].text).toBe("commands:fight.actions.fightActionEffects.opponent.damages");
	});
	it("lays the damage of a state at the door of the fighter across", () => {
		const poison = record({
			fighter: { isSelf: false }, fightActionId: "poisoned", status: "active", fightActionEffectDealt: { damages: 17 }
		});
		expect(fightBlow(poison)).toMatchObject({
			side: "self",
			minor: true,
			figure: {
				side: "opponent", amount: 17, gain: false
			}
		});
		expect(fightVictim(fightCue(poison.entry))).toBe("opponent");

		// On the side of the fighter across, the sentence has to say whom it is about.
		expect(fightBlow(poison).story).toBe("app:battle.story.sentence");
	});
	it("keeps a state that costs nothing on the side of its bearer", () => {
		expect(fightBlow(record({
			fightActionId: "paralyzed", status: "noAction"
		})).side).toBe("self");
	});
	it("tells a knockout over a critical, and only for the blow that brings a fighter down", () => {
		const critical = {
			status: "critical", fightActionEffectDealt: { damages: 30 }
		};
		expect(fightBlow(record(critical, {
			before: 30, after: 0
		})).emphasis).toBe("knockout");
		expect(fightBlow(record(critical, {
			before: 80, after: 50
		})).emphasis).toBe("critical");
		expect(fightBlow(record(critical, {
			before: 0, after: 0
		})).emphasis).toBe("critical");
	});
});

describe("the thread of a fight", () => {
	it("is cut at each action of the player, with the turn it began on", () => {
		const at = (sequence: number, numberOfTurn: number, entry: Partial<FightLogEntry>): FightLogRecord => {
			const played = record(entry, {
				before: 80, after: 80
			});
			return {
				...played,
				sequence,
				before: played.before && {
					...played.before, numberOfTurn
				}
			};
		};
		const theirs = { fighter: { isSelf: false } };
		const poison = {
			fightActionId: "poisoned", status: "active"
		};
		expect(fightExchanges([
			at(1, 1, theirs),
			at(2, 2, {}),
			at(3, 3, theirs),
			at(4, 4, poison),
			at(5, 4, {}),
			at(6, 6, {
				fightActionId: "outOfBreath", status: "active"
			})
		]).map(({
			turn, records
		}) => [turn, records.map(({ sequence }) => sequence)])).toEqual([
			[1, [1]],
			[
				2, [
					2,
					3,
					4
				]
			],
			[4, [5]],
			[6, [6]]
		]);
		expect(fightExchanges([])).toEqual([]);
	});
});
