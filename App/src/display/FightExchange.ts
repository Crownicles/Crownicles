import { FightLogRecord } from "@/src/store/FightStore";
import {
	fightConsequences, fightStory
} from "@/src/display/Fight";
import {
	FIGHT_OUTCOMES, FightCue, FightSide, fightCue
} from "@/src/display/FightMotion";
import { storySpans } from "@/src/display/Markdown";
import { i18n } from "@/src/translations/i18n";

/** What a blow is remembered for: the screen shakes and slows down on it. */
export const FIGHT_EMPHASES = {
	CRITICAL: "critical", KNOCKOUT: "knockout"
} as const;
export type FightEmphasis = typeof FIGHT_EMPHASES[keyof typeof FIGHT_EMPHASES];

export type EnergyChange = {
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
export function energyChange(cue: FightCue, side: FightSide): EnergyChange {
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

export function exchangeEnergy(records: readonly FightLogRecord[], side: FightSide): EnergyChange {
	return records.map(({ entry }) => energyChange(fightCue(entry), side)).reduce((total, change) => ({
		lost: total.lost + change.lost, gained: total.gained + change.gained
	}), {
		lost: 0, gained: 0
	});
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

function plainText(markdown: string): string {
	return storySpans(markdown).map(({ text }) => text)
		.join("")
		.trim();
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

function blowOutcome(record: FightLogRecord, cue: FightCue, figure: BlowFigure | null): string | null {
	if (cue.missed) {
		return i18n.t(cue.outcome === FIGHT_OUTCOMES.FIZZLED ? "app:battle.noEffect" : "app:battle.missed");
	}
	const told = toldByFigure(record, figure);
	const effects = fightConsequences(record.entry).filter(({ id }) => id !== told);
	if (effects.length > 0) {
		return effects.map(({ text }) => plainText(text)).join(" · ");
	}
	const story = figure ? null : fightStory(record.entry);
	return story ? plainText(story) : null;
}

export function fightBlow(record: FightLogRecord): FightBlow {
	const cue = fightCue(record.entry);
	const side = blowSide(cue);
	const figure = blowFigure(cue, side);
	return {
		side, figure, minor: isMinorEvent(record), emphasis: fightEmphasis(record), outcome: blowOutcome(record, cue, figure)
	};
}

/** Whether an exchange cost or gave any energy: with nothing to count, there is nothing to sum up. */
export function movesEnergy(records: readonly FightLogRecord[]): boolean {
	return (["self", "opponent"] as const).some(side => {
		const {
			lost, gained
		} = exchangeEnergy(records, side);
		return lost + gained > 0;
	});
}

/** Everything since the player last chose an action, that action included: what they have to know before the next one. */
export function currentExchange(records: readonly FightLogRecord[]): FightLogRecord[] {
	const start = records.findLastIndex(record => record.entry.fighter.isSelf && !isMinorEvent(record));
	return records.slice(Math.max(start, 0));
}
