import { FightFighter } from "ws-packets/src/objects/Fight";
import { capitalized } from "@/src/display/Affections";
import { joinFacts } from "@/src/display/Facts";
import {
	fightActionName, fightEntryTitle
} from "@/src/display/Fight";
import { fightBlow } from "@/src/display/FightExchange";
import { formatNumber } from "@/src/display/Amounts";
import { petName } from "@/src/display/PetDisplay";
import type { FightLogRecord } from "@/src/store/FightStore";
import { i18n } from "@/src/translations/i18n";

function outOf(value: number, max: number | undefined): string {
	return max === undefined
		? formatNumber(value)
		: i18n.t("app:profile.formats.progress", {
			value, max
		});
}

/** How a fighter stands, as their card draws it: a screen reader takes the card as one button and would skip its gauges. */
export function fighterState({
	stats, alteration
}: FightFighter): string {
	return joinFacts([
		`${i18n.t("app:arena.energy")} ${outOf(stats.power, stats.maxEnergy)}`,
		`${i18n.t("app:arena.breath")} ${outOf(stats.breath, stats.maxBreath)}`,
		alteration ? capitalized(fightActionName(alteration)) : null
	]);
}

/** What just happened, whose doing it is and whose energy it moved. */
export function spokenBlow(record: FightLogRecord, opponentName: string): string {
	const {
		side, figure, outcome
	} = fightBlow(record);
	const nameOf = (fighter: typeof side): string => fighter === "self" ? i18n.t("app:arena.you") : opponentName;
	const { pet } = record.entry;
	return joinFacts([
		`${nameOf(side)} : ${pet ? petName(pet) : fightEntryTitle(record.entry)}`,
		figure && `${nameOf(figure.side)} ${figure.gain ? "+" : "−"}${formatNumber(figure.amount)} ${i18n.t("app:arena.energy")}`,
		outcome
	]);
}
