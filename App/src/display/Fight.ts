import {
	FightParticipant, FightLogEntry, FightEffect
} from "ws-packets/src/objects/Fight";
import { i18n } from "@/src/translations/i18n";
import {
	FightImpact, isAlterationEntry
} from "@/src/display/FightMotion";
import type { FightEffectTone } from "@/src/components/FightNarrative";
import { formatNumber } from "@/src/display/Amounts";
import {
	affectionName, capitalized
} from "@/src/display/Affections";
import { fightAffectionShare } from "@/src/display/FightAffections";
import { joinFacts } from "@/src/display/Facts";
import { petName } from "@/src/display/PetDisplay";

const PLAIN_STATUS = "normal";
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

/** The state a fighter is in and what it does to them, in a few words; a server of before these texts only has the name. */
export function alterationState(alterationId: string): {
	name: string; effect: string;
} {
	return {
		name: i18n.t(`models:fight_actions.${alterationId}.stateName`, { defaultValue: capitalized(fightActionName(alterationId)) }),
		effect: i18n.t(`models:fight_actions.${alterationId}.stateEffect`, { defaultValue: "" })
	};
}

export function alterationSentence(alterationId: string): string {
	const {
		name, effect
	} = alterationState(alterationId);
	return joinFacts([name, effect]);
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

/** Who an effect touches, and in whose bubble or line it is told: true for the player. */
type EffectReading = {
	touchesPlayer: boolean; toldByPlayer: boolean;
};

const REFLECTED_DAMAGES = "reflectedDamages";

/** What the player has of their own, that the opponent acts on: without saying so, it would read as the opponent's. */
const PLAYER_VALUES: ReadonlySet<string> = new Set([
	"attack",
	"defense",
	"speed",
	"breath",
	"energy"
]);

/**
 * What touches the one it is told by goes without saying whose; what touches the fighter across always says it.
 * A state is the exception: it is told to the player in a full sentence, whoever bears it.
 */
function effectText(key: string, {
	touchesPlayer, toldByPlayer
}: EffectReading, values: Record<string, unknown>): string {
	const wording = (reader: EffectSide): string => i18n.t(`commands:fight.actions.fightActionEffects.${reader}.${key}`, {
		...values, defaultValue: ""
	});
	if (key === "newAlteration") {
		return wording(touchesPlayer ? "self" : "opponent");
	}
	if (touchesPlayer === toldByPlayer) {
		return wording("self") || wording("opponent");
	}
	return touchesPlayer && PLAYER_VALUES.has(key) ? i18n.t(`app:battle.yours.${key}`, values) : wording("opponent");
}

function effectLines(effect: FightEffect | undefined, side: EffectSide, actor: EffectReading): FightConsequence[] {
	if (!effect) {
		return [];
	}
	return Object.entries(effect).flatMap(([key, value]): FightConsequence[] => {
		const reading: EffectReading = {
			...actor, touchesPlayer: side === "self" || key === REFLECTED_DAMAGES ? actor.touchesPlayer : !actor.touchesPlayer
		};
		const common = {
			id: `${side}-${key}`, tone: EFFECT_TONES[key] ?? "neutral", ...EFFECT_ICONS[key] ? { iconPath: EFFECT_ICONS[key] } : {}
		};
		if (typeof value === "number") {
			const text = effectText(key, reading, {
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
		const text = effectText(key, reading, { effect: fightActionName(value) });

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

/** The damage of an alteration is suffered by the fighter it is told of, although Core lists it among what they deal. */
function alterationLines(entry: FightLogEntry, bearer: EffectReading): FightConsequence[] {
	const damages = entry.fightActionEffectDealt?.damages;
	return effectLines(entry.fightActionEffectDealt, "opponent", bearer).map(consequence => damages && consequence.id === "opponent-damages"
		? {
			...consequence, text: effectText("damages", bearer, { amount: damages })
		}
		: consequence);
}

/**
 * In the order of the Discord history: effects received by the actor, then effects dealt to its target.
 * They are told by the actor, except in the bubble of the fighter across when a state gnaws its bearer.
 */
export function fightConsequences(entry: FightLogEntry, toldByPlayer = entry.fighter.isSelf): FightConsequence[] {
	const actor: EffectReading = {
		touchesPlayer: entry.fighter.isSelf, toldByPlayer
	};
	return [...effectLines(entry.fightActionEffectReceived, "self", actor), ...isAlterationEntry(entry) ? alterationLines(entry, actor) : effectLines(entry.fightActionEffectDealt, "opponent", actor)]
		.map(consequence => withAffectionShare(consequence, entry.affectionShares));
}

function narrativeActor(entry: FightLogEntry): string {
	if (entry.fighter.name || entry.fighter.monsterId) {
		return fighterDisplayName(entry.fighter);
	}
	return i18n.t(entry.fighter.isSelf ? "app:battle.story.self" : "app:battle.story.opponent");
}

/** The Core reports the effects of the substituted action, so its name is the one the story must use. */
function executedActionId(entry: FightLogEntry): string {
	return entry.usedFightActionId ?? entry.fightActionId;
}

/** Discord picks a random variant; the app keeps the one drawn for a given action so it never changes while read. */
function attackResult(entry: FightLogEntry, seed: number): string {
	const actionId = executedActionId(entry);
	const attack = fightActionName(actionId);
	const status = entry.status ?? PLAIN_STATUS;
	const variants = i18n.tArray(`commands:fight.actions.attacksResults.${status}`);
	if (!variants.length) {
		return i18n.t("app:battle.story.generic", { attack });
	}
	return i18n.t(`commands:fight.actions.attacksResults.${status}.${Math.abs(seed) % variants.length}`, {
		attack: `**${attack}**`, article: i18n.t(`models:fight_actions.${actionId}.article`, { defaultValue: "" })
	});
}

/** The sentence of an attack which did not simply hit; none for a status the game has no sentence for. */
function remarkableResult(entry: FightLogEntry, seed: number): string {
	const status = entry.status ?? PLAIN_STATUS;
	return status !== PLAIN_STATUS && i18n.tArray(`commands:fight.actions.attacksResults.${status}`).length > 0
		? attackResult(entry, seed)
		: "";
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
	return descriptiveAction(entry) || attackResult(entry, seed);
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

/** The name of an event in the thread: a pet goes by its own. */
export function blowName(entry: FightLogEntry): string {
	return entry.pet ? petName(entry.pet) : fightEntryTitle(entry);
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

/**
 * What a bubble says instead of a mere name, in the words of the journal: a critical, a failure, a pet, a state, or what an
 * attack has of its own. A plain hit has nothing to add. The side of the bubble tells who attacks, so an attack goes without
 * its subject. What a pet or a state does to a fighter names them: "is helped by" would not say who.
 */
export function fightStory(entry: FightLogEntry, seed: number, named: boolean): string | null {
	const startingState = startingStateNarrative(entry);
	if (startingState) {
		return startingState;
	}
	const action = descriptiveAction(entry) || remarkableResult(entry, seed);
	if (!action) {
		return null;
	}
	return named || DESCRIPTIVE_STATUSES.has(entry.status ?? "")
		? i18n.t("app:battle.story.sentence", {
			fighter: narrativeActor(entry), action
		})
		: capitalized(action);
}
