import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

/** The names the profile already gives to the units an amount may wear. */
const UNIT_FIELDS: Readonly<Record<string, string>> = {
	money: "money",
	lostMoney: "money",
	gem: "gems",
	token: "tokens",
	health: "health",
	lostHealth: "health",
	energy: "energy",
	xp: "experience",
	score: "score",
	glory: "glory",
	attack: "attack",
	defense: "defense",
	speed: "speed",
	breath: "breath",
	breathRegen: "breathRegen"
};

/** What a screen reader says of a unit drawn as an emoji; empty for one without a name of its own. */
export function unitName(unit: string): string {
	const field = UNIT_FIELDS[unit];
	return field ? i18n.t(`app:profile.fields.${field}`) : "";
}

/** An amount as a screen reader says it, where the eye sees a number beside an emoji. */
export function spokenAmount(amount: number, unit: string): string {
	return `${formatNumber(amount)} ${unitName(unit)}`.trim();
}
