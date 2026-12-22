import {
	BIG_EVENT_DATA_KINDS, ReactionCollectorData
} from "ws-packets/src/fromServer/collectors";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { i18n } from "@/src/translations/i18n";

/** Whether an affection of the player hides what the choices are. */
export function choicesMasked(data: ReactionCollectorData): boolean {
	return "choicesMasked" in data.data && data.data.choicesMasked === true;
}

function eventWarnings(data: ReactionCollectorData): string[] {
	if (data.type !== BIG_EVENT_DATA_KINDS.COLLECTOR || !data.data.warnings) {
		return [];
	}
	const {
		randomChoice, randomDestination, fleesFight, fight
	} = data.data.warnings;
	return [
		...randomChoice ? [i18n.t("models:alterations.effects.randomBigEventChoiceChance")] : [],
		...randomDestination ? [i18n.t("commands:report.status.destination")] : [],
		...fleesFight ? [i18n.t("commands:report.status.flee")] : [],
		...fight ? [i18n.t("commands:report.status.fight", { effect: fightAffection(fight, AFFECTION_PERSPECTIVES.SELF) })] : []
	];
}

/** What the affection of the player may do to the choice they are about to make, told before they make it. */
export function choiceWarnings(data: ReactionCollectorData): string[] {
	return [...choicesMasked(data) ? [i18n.t("models:alterations.effects.masksChoices")] : [], ...eventWarnings(data)];
}
