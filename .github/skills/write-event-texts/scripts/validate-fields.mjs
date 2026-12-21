import { entriesOf } from "./common.mjs";
import { get, getOrEmpty } from "./python.mjs";

export function isPositiveInteger(value) {
	return Number.isInteger(value) && value > 0;
}

export function eventOutcomes(possibilities) {
	return entriesOf(possibilities).flatMap(([name, possibility]) => entriesOf(get(possibility, "outcomes", {}))
		.map(([outcome, x]) => ({ name, outcome, x, req: getOrEmpty(x, "requirements") })));
}

export function outcomeText(possibilities, { name, outcome }) {
	return get(get(get(possibilities, name, {}), "outcomes", {}), outcome, "");
}

export function introVariantKeys(possibilities) {
	return new Set(eventOutcomes(possibilities).map(({ x }) => get(x, "introVariant"))
		.filter(variant => typeof variant === "string"));
}
