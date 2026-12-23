import {
	FightParticipant, FightLogEntry, FightEffect
} from "ws-packets/src/objects/Fight";
import { i18n } from "@/src/translations/i18n";
import {
	FIGHT_IMPACT_SOURCES, FightImpact, fightCue
} from "@/src/display/FightMotion";
import type { FightEffectTone } from "@/src/components/FightNarrative";
import { formatNumber } from "@/src/display/Amounts";
import {
	affectionName, capitalized
} from "@/src/display/Affections";
import { fightAffectionShare } from "@/src/display/FightAffections";
import { petName } from "@/src/display/PetDisplay";
import { storySpans } from "@/src/display/Markdown";

const DESCRIPTIVE_STATUSES = new Set([
	"new",
	"active",
	"stop",
	"randomAction",
	"noAction",
	"generalEffect",
	"success",
	"afraid",
	"failure"
]);

export function fighterSubtitle(fighter: FightParticipant): string {
	const classLabel = fighter.classId === undefined ? "" : i18n.t(`models:classes.${fighter.classId}`);
	const level = fighter.level === undefined ? "" : i18n.t("app:battle.level", { level: fighter.level });
	return [classLabel, level].filter(Boolean).join(" · ");
}

/** A guard of the king's library goes by a first name; those fought before it existed have none. */
export function kingGuardName(guardId: number | undefined): string {
	return guardId === undefined
		? i18n.t("app:arena.kingGuards.unnamed")
		: i18n.t("commands:fight.kingGuard.displayName", { name: i18n.t(`kingGuards:names.${guardId}`) });
}

export function monsterName(monsterId: string): string {
	return i18n.t(`models:monsters.${monsterId}.name`, { defaultValue: i18n.t("app:arena.opponent") });
}

export function fighterName(fighter: FightParticipant): string {
	if (fighter.isSelf) {
		return i18n.t("app:arena.you");
	}
	if (fighter.isKingGuard) {
		return kingGuardName(fighter.kingGuardId);
	}
	if (fighter.monsterId) {
		return monsterName(fighter.monsterId);
	}
	return fighter.name ?? i18n.t("error:unknownPlayer");
}

export function fighterDisplayName(fighter: FightParticipant): string {
	return fighter.name ?? fighterName(fighter);
}

export function fightActionName(actionId: string): string {
	return i18n.t(`models:fight_actions.${actionId}.name`, {
		count: 1, defaultValue: i18n.t("app:arena.action")
	});
}

export function fightImpactLabel(impact: FightImpact): string {
	const delta = impact.kind === "damage" ? -impact.amount : impact.amount;
	return `${delta >= 0 ? "+" : "-"}${formatNumber(Math.abs(impact.amount))}`;
}

const EFFECT_TONES: Readonly<Record<string, FightEffectTone>> = {
	damages: "damage", reflectedDamages: "damage", energy: "gain", breath: "breath"
};

const EFFECT_ICONS: Readonly<Record<string, string>> = {
	damages: "unitValues.lostHealth",
	reflectedDamages: "unitValues.lostHealth",
	energy: "unitValues.energy",
	breath: "unitValues.breath",
	attack: "unitValues.attack",
	defense: "unitValues.defense",
	speed: "unitValues.speed"
};

export type FightConsequence = {
	id: string; tone: FightEffectTone; text: string; iconPath?: string;
};

type EffectSide = "self" | "opponent";

const OTHER_SIDE: Readonly<Record<EffectSide, EffectSide>> = {
	self: "opponent", opponent: "self"
};

/** Damage an action turns back on whoever plays it, on either side of its effects. */
const RECOIL_IDS = new Set([
	"self-damages",
	"self-reflectedDamages",
	"opponent-reflectedDamages"
]);

/**
 * The game words an effect for whoever acts, while the player always reads it as themself: what the opponent does to
 * its own opponent is done to the player. The wording of the acting side remains for an effect the other side has none for.
 */
function effectText(side: EffectSide, key: string, ownAction: boolean, values: Record<string, unknown>): string {
	const wording = (reader: EffectSide): string => i18n.t(`commands:fight.actions.fightActionEffects.${reader}.${key}`, {
		...values, defaultValue: ""
	});
	if (ownAction) {
		return wording(side);
	}
	return RECOIL_IDS.has(`${side}-${key}`)
		? i18n.t("app:battle.opponentRecoil", values)
		: wording(OTHER_SIDE[side]) || wording(side);
}

function effectLines(effect: FightEffect | undefined, side: EffectSide, ownAction: boolean): FightConsequence[] {
	if (!effect) {
		return [];
	}
	return Object.entries(effect).flatMap(([key, value]): FightConsequence[] => {
		const common = {
			id: `${side}-${key}`, tone: EFFECT_TONES[key] ?? "neutral", ...EFFECT_ICONS[key] ? { iconPath: EFFECT_ICONS[key] } : {}
		};
		if (typeof value === "number") {
			const text = effectText(side, key, ownAction, {
				operator: value >= 0 ? "+" : "-", amount: Math.abs(value)
			});
			return text
				? [
					{
						...common, text
					}
				]
				: [];
		}
		if (!value) {
			return [];
		}
		const text = effectText(side, key, ownAction, { effect: fightActionName(value) });

		// An alteration is better recognised by its own icon than by a generic one.
		return text
			? [
				{
					...common, text, iconPath: `fightActions.${value}`
				}
			]
			: [];
	});
}

type AffectionShares = NonNullable<FightLogEntry["affectionShares"]>;

/** Which value of an action an affection may have a part in, by the chip that shows it. */
const SHARED_VALUES: Readonly<Record<string, {
	share: keyof AffectionShares; value: "damages" | "energy";
}>> = {
	"opponent-damages": {
		share: "damages", value: "damages"
	},
	"self-energy": {
		share: "energy", value: "energy"
	},
	"opponent-energy": {
		share: "opponentEnergy", value: "energy"
	}
};

function withAffectionShare(consequence: FightConsequence, shares: AffectionShares | undefined): FightConsequence {
	const shared = SHARED_VALUES[consequence.id];
	const share = shared && shares?.[shared.share];
	return share
		? {
			...consequence, text: `${consequence.text}${fightAffectionShare(share, shared.value)}`
		}
		: consequence;
}

/** In the order of the Discord history: effects received by the actor, then effects dealt to its target. */
export function fightConsequences(entry: FightLogEntry): FightConsequence[] {
	const ownAction = entry.fighter.isSelf;
	return [...effectLines(entry.fightActionEffectReceived, "self", ownAction), ...effectLines(entry.fightActionEffectDealt, "opponent", ownAction)]
		.map(consequence => withAffectionShare(consequence, entry.affectionShares));
}

/** The number an action is remembered by, and whether the player pays for it, gains by it, or deals it. */
export type FightHeadline = {
	impact: FightImpact; tone: "loss" | "gain" | "dealt";
};

function impactTone(impact: FightImpact): FightHeadline["tone"] {
	const hurts = impact.kind === "damage" ? impact.amount > 0 : impact.amount < 0;
	if (hurts) {
		return impact.side === "self" ? "loss" : "dealt";
	}
	return impact.side === "self" ? "gain" : "loss";
}

/** The damage dealt is told as the number of the action; everything else it did stays a chip. */
export function fightHeadline(entry: FightLogEntry): {
	headline: FightHeadline | null; others: FightConsequence[];
} {
	const consequences = fightConsequences(entry);
	const impact = fightCue(entry).impacts.find(({
		kind, source
	}) => kind === "damage" && source === FIGHT_IMPACT_SOURCES.DEALT);
	if (!impact) {
		return {
			headline: null, others: consequences
		};
	}
	return {
		headline: {
			impact, tone: impactTone(impact)
		},

		// An affection's part in the damage is written on the chip: it stays when there is one to tell.
		others: entry.affectionShares?.damages ? consequences : consequences.filter(({ id }) => id !== "opponent-damages")
	};
}

/** What an action did, short enough for one line: its numbers, or else its first effect in words. */
export function fightLineOutcome(entry: FightLogEntry): {
	numbers: FightHeadline[]; words: string | null;
} {
	const numbers = fightCue(entry).impacts.filter(({ kind }) => kind !== "breath").map(impact => ({
		impact, tone: impactTone(impact)
	}));
	const [first] = numbers.length > 0 ? [] : fightConsequences(entry);
	return {
		numbers,
		words: first
			? storySpans(first.text).map(({ text }) => text)
				.join("")
			: null
	};
}

/** The player's own move, as opposed to what their pet or a state does on their side. */
function isPlayerMove(entry: FightLogEntry): boolean {
	return entry.fighter.isSelf && !entry.pet && !fightCue(entry).periodic;
}

/** Everything since the player last chose an action, that action included: what they have to know before the next one. */
export function currentExchange<Entry extends { entry: FightLogEntry }>(entries: readonly Entry[]): Entry[] {
	const start = entries.findLastIndex(({ entry }) => isPlayerMove(entry));
	return entries.slice(Math.max(start, 0));
}

function narrativeActor(entry: FightLogEntry): string {
	if (entry.fighter.name || entry.fighter.monsterId) {
		return fighterDisplayName(entry.fighter);
	}
	return i18n.t(entry.fighter.isSelf ? "app:battle.story.self" : "app:battle.story.opponent");
}

/** Discord picks a random variant; the app keeps the one drawn for a given action so it never changes while read. */
function attackResult(entry: FightLogEntry, seed: number, attack: string): string {
	const status = entry.status ?? "normal";
	const variants = i18n.tArray(`commands:fight.actions.attacksResults.${status}`);
	if (!variants.length) {
		return i18n.t("app:battle.story.generic", { attack });
	}
	return i18n.t(`commands:fight.actions.attacksResults.${status}.${Math.abs(seed) % variants.length}`, { attack });
}

/** The Core reports the effects of the substituted action, so its name is the one the story must use. */
function executedActionId(entry: FightLogEntry): string {
	return entry.usedFightActionId ?? entry.fightActionId;
}

/** What the game has to say about this action beyond its name and outcome; empty for a plain hit or miss. */
function descriptiveAction(entry: FightLogEntry): string {
	const actionId = executedActionId(entry);
	const petNickname = entry.pet ? petName(entry.pet) : "";

	// Same order as the Discord history, so both frontends tell the same thing about an action.
	if (DESCRIPTIVE_STATUSES.has(entry.status ?? "")) {
		return i18n.t(`models:fight_actions.${actionId}.${entry.status}`, {
			petNickname, defaultValue: ""
		});
	}
	if (entry.customMessage) {
		return i18n.t(`models:fight_actions.${actionId}.customMessage`, { defaultValue: "" });
	}
	if (entry.customMessageFail) {
		return i18n.t(`models:fight_actions.${actionId}.customMessageFail`, { defaultValue: "" });
	}
	return "";
}

function narrativeAction(entry: FightLogEntry, seed: number): string {
	return descriptiveAction(entry) || attackResult(entry, seed, fightActionName(executedActionId(entry)));
}

export function fightEntryTitle(entry: FightLogEntry): string {
	if (entry.affectionStartingState) {
		return affectionName(entry.affectionStartingState.affectionId);
	}
	if (entry.pet) {
		return i18n.t("app:battle.story.petAction", { pet: petName(entry.pet) });
	}
	const actionId = executedActionId(entry);
	return actionId === entry.fightActionId
		? capitalized(fightActionName(actionId))
		: i18n.t("app:battle.story.substitution", {
			selected: fightActionName(entry.fightActionId), used: fightActionName(actionId)
		});
}

/** Before the first turn, an affection sets the state its bearer starts in, unless their weapon keeps it away. */
function startingStateNarrative(entry: FightLogEntry): string | null {
	if (!entry.affectionStartingState) {
		return null;
	}
	const {
		affectionId, startingState
	} = entry.affectionStartingState;
	return i18n.t(`commands:fight.actions.affectionStartingState.${startingState.outcome}.${affectionId}`, {
		fighter: narrativeActor(entry), enchantmentId: startingState.enchantmentId
	});
}

export function fightNarrative(entry: FightLogEntry, seed = 0): string {
	const startingState = startingStateNarrative(entry);
	if (startingState) {
		return startingState;
	}
	return i18n.t("app:battle.story.sentence", {
		fighter: narrativeActor(entry), action: narrativeAction(entry, seed)
	});
}

/** The story only when it teaches something: a plain hit or miss is already said by its name and badge. */
export function fightStory(entry: FightLogEntry): string | null {
	const startingState = startingStateNarrative(entry);
	if (startingState) {
		return startingState;
	}
	const action = descriptiveAction(entry);
	return action
		? i18n.t("app:battle.story.sentence", {
			fighter: narrativeActor(entry), action
		})
		: null;
}
