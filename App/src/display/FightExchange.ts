import { FightLogRecord } from "@/src/store/FightStore";
import {
	fightConsequences, fightStory
} from "@/src/display/Fight";
import {
	FIGHT_OUTCOMES, FightCue, FightSide, fightCue
} from "@/src/display/FightMotion";
import { plainStory } from "@/src/display/Markdown";
import { i18n } from "@/src/translations/i18n";

/** What a blow is remembered for: the screen shakes and slows down on it. */
export const FIGHT_EMPHASES = {
	CRITICAL: "critical", KNOCKOUT: "knockout"
} as const;
export type FightEmphasis = typeof FIGHT_EMPHASES[keyof typeof FIGHT_EMPHASES];

type EnergyChange = {
	lost: number; gained: number;
};

/** The number written on a blow: whose energy it moved, and which way. */
export type BlowFigure = {
	side: FightSide; amount: number; gain: boolean;
};

/** One event of a fight, as its bubble tells it. */
export type FightBlow = {
	side: FightSide;

	/** A pet or a state, which comes with a move rather than being one. */
	minor: boolean;
	figure: BlowFigure | null;
	emphasis: FightEmphasis | null;

	/** Its sentence, as the journal tells it; none for a plain hit. */
	story: string | null;

	/** Said once the blow has landed: a miss, or what it did beyond its number. */
	outcome: string | null;
};

const OTHER_SIDE: Readonly<Record<FightSide, FightSide>> = {
	self: "opponent", opponent: "self"
};

export function isMinorEvent({ entry }: Pick<FightLogRecord, "entry">): boolean {
	return Boolean(entry.pet) || fightCue(entry).periodic;
}

/** The energy an action takes from a fighter and gives back to them. */
function energyChange(cue: FightCue, side: FightSide): EnergyChange {
	const changes = cue.impacts
		.filter(impact => impact.side === side && impact.kind !== "breath")
		.map(({
			kind, amount
		}) => kind === "damage" ? -amount : amount);
	const sum = (values: number[]): number => values.reduce((total, value) => total + Math.abs(value), 0);
	return {
		lost: sum(changes.filter(change => change < 0)), gained: sum(changes.filter(change => change > 0))
	};
}

/** Whose doing an event is: a state that gnaws its bearer is the work of the fighter across. */
export function blowSide(cue: FightCue): FightSide {
	return cue.periodic && energyChange(cue, cue.actor).lost > 0 ? OTHER_SIDE[cue.actor] : cue.actor;
}

/** The fighter an action hurts, if any. */
export function fightVictim(cue: FightCue): FightSide | null {
	return energyChange(cue, cue.target).lost > 0 ? cue.target : null;
}

function knocksOut({
	before, after
}: FightLogRecord): boolean {
	if (!before || !after) {
		return false;
	}
	const standing = Math.min(before.activeFighter.stats.power, before.defendingFighter.stats.power) > 0;
	return standing && Math.min(after.activeFighter.stats.power, after.defendingFighter.stats.power) <= 0;
}

export function fightEmphasis(record: FightLogRecord): FightEmphasis | null {
	if (knocksOut(record)) {
		return FIGHT_EMPHASES.KNOCKOUT;
	}
	return fightCue(record.entry).critical ? FIGHT_EMPHASES.CRITICAL : null;
}

/** What it takes from the fighter across comes first, then what it gives its author, then what it costs them. */
function blowFigure(cue: FightCue, side: FightSide): BlowFigure | null {
	const across = energyChange(cue, OTHER_SIDE[side]);
	const own = energyChange(cue, side);
	return [
		{
			side: OTHER_SIDE[side], amount: across.lost, gain: false
		},
		{
			side, amount: own.gained, gain: true
		},
		{
			side, amount: own.lost, gain: false
		}
	].find(({ amount }) => amount > 0) ?? null;
}

/** The effect the number already tells, unless an affection's part in it is still to be said. */
function toldByFigure(record: FightLogRecord, figure: BlowFigure | null): string | null {
	const { affectionShares } = record.entry;
	if (!figure) {
		return null;
	}
	if (figure.gain) {
		return affectionShares?.energy ? null : "self-energy";
	}
	return affectionShares?.damages ? null : "opponent-damages";
}

/** A sign stays on the line of its figure: phones break a line after a hyphen, not after a minus. */
function unbrokenFigures(text: string): string {
	return text.replaceAll(/ (?<sign>[+\-]) (?=\d)/gu, (_match, sign: string) => `\u00a0${sign === "-" ? "\u2212" : sign}\u00a0`);
}

/** What the number and the sentence leave to be said: a miss nothing tells, or what the blow did beyond its number. */
function blowOutcome(record: FightLogRecord, cue: FightCue, figure: BlowFigure | null, story: string | null): string | null {
	if (cue.missed) {
		return story ? null : i18n.t(cue.outcome === FIGHT_OUTCOMES.FIZZLED ? "app:battle.noEffect" : "app:battle.missed");
	}
	const told = toldByFigure(record, figure);
	const effects = fightConsequences(record.entry, blowSide(cue) === "self").filter(({ id }) => id !== told);
	return effects.length > 0 ? effects.map(({ text }) => unbrokenFigures(plainStory(text).trim())).join(" · ") : null;
}

/** A quieter fight goes without the sentence, unless it is all there is to say: a state which begins or ends, a blow in preparation. */
export function fightBlow(record: FightLogRecord, told = true): FightBlow {
	const cue = fightCue(record.entry);
	const side = blowSide(cue);
	const figure = blowFigure(cue, side);
	const sentence = fightStory(record.entry, record.sequence, (side === "self") !== record.entry.fighter.isSelf);
	const saidWithout = figure !== null || blowOutcome(record, cue, figure, null) !== null;
	const story = told || !saidWithout ? sentence : null;
	return {
		side, figure, story, minor: isMinorEvent(record), emphasis: fightEmphasis(record), outcome: blowOutcome(record, cue, figure, story)
	};
}

/** What the game plays in place of an attack chosen without the breath for it. */
const OUT_OF_BREATH = "outOfBreath";

/** An action the player chose, even if they had no breath left for it: it opens an exchange. */
export function isOwnMove(record: FightLogRecord): boolean {
	const { entry } = record;
	return entry.fighter.isSelf && (!isMinorEvent(record) || entry.fightActionId === OUT_OF_BREATH);
}

/** What the player did and all that came of it, until they act again: the last one is what they have to know before choosing. */
export type FightExchange = {

	/** The turn it began on, when the game said it. */
	turn: number | undefined; records: FightLogRecord[];
};

/** The whole fight, cut at each action of the player; what an opponent quicker than them did first stands alone. */
export function fightExchanges(records: readonly FightLogRecord[]): FightExchange[] {
	const exchanges: FightExchange[] = [];
	for (const record of records) {
		const last = exchanges.at(-1);
		if (last && !isOwnMove(record)) {
			last.records.push(record);
			continue;
		}
		exchanges.push({
			turn: record.before?.numberOfTurn, records: [record]
		});
	}
	return exchanges;
}
