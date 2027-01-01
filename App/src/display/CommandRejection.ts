import {
	COMMAND_REJECTIONS, CommandRejection, UNAVAILABILITY_CAUSES, UnavailabilityCause
} from "ws-packets/src/objects/CommandRejection";
import {
	ACTIVITY_EXITS, ActivityExit, AffectionRefusal
} from "ws-packets/src/objects/Affection";
import { plainStory } from "@/src/display/Markdown";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { Lock } from "@/src/design/Sections";
import {
	formatDurationMinutes, MILLISECONDS_PER_MINUTE
} from "@/src/display/ItemEffects";
import { i18n } from "@/src/translations/i18n";

export type PlayerEffect = ProfileRes["effect"];

type EffectRejection = Extract<CommandRejection, { type: typeof COMMAND_REJECTIONS.EFFECT }>;

/** The ways out of an activity the adventure tab offers a button for. */
const EXITS_FROM_ADVENTURE: ReadonlySet<ActivityExit> = new Set([
	ACTIVITY_EXITS.FORCED_WAKE,
	ACTIVITY_EXITS.SET_OFF,
	ACTIVITY_EXITS.TOKENS
]);

/** Why an affection forbids the very thing the player asked for. */
export function affectionRefusalMessage(refusal: AffectionRefusal, affectionId: string): string {
	return plainStory(i18n.t(`error:alterationRefusals.${refusal.flag}.${refusal.action}`, { affectionId }));
}

function effectRejectionMessage({
	currentEffectId, remainingTime, affectionRefusal, exits
}: EffectRejection): string {
	if (affectionRefusal) {
		return affectionRefusalMessage(affectionRefusal, currentEffectId);
	}
	const effect = i18n.t(`error:effects.${currentEffectId}.self`);
	const message = remainingTime > 0
		? i18n.t("app:requirements.effect", {
			effect, duration: formatDurationMinutes(remainingTime / MILLISECONDS_PER_MINUTE)
		})
		: effect;
	return exits?.some(exit => EXITS_FROM_ADVENTURE.has(exit)) ? `${message} ${i18n.t("app:requirements.exits")}` : message;
}

const UNAVAILABILITY_TEXTS: Record<UnavailabilityCause, string> = {
	[UNAVAILABILITY_CAUSES.MAINTENANCE]: "error:maintenance",
	[UNAVAILABILITY_CAUSES.RESET]: "error:resetIsNow",
	[UNAVAILABILITY_CAUSES.SEASON_END]: "error:seasonEndIsNow",
	[UNAVAILABILITY_CAUSES.BANNED]: "error:banned",
	[UNAVAILABILITY_CAUSES.INTERNAL]: "app:requirements.internal"
};

const GAME_PAUSES: ReadonlySet<UnavailabilityCause> = new Set([
	UNAVAILABILITY_CAUSES.MAINTENANCE,
	UNAVAILABILITY_CAUSES.RESET,
	UNAVAILABILITY_CAUSES.SEASON_END
]);

/** The game is paused for everyone and comes back by itself, without anything for the player to do. */
export function isGamePaused(rejection: CommandRejection): boolean {
	return rejection.type === COMMAND_REJECTIONS.UNAVAILABLE && GAME_PAUSES.has(rejection.cause);
}

/** Whether asking the same thing again may be answered: a pause ends and a failure of the server may pass, a rule of the game does not. */
export function mayPass(rejection: CommandRejection): boolean {
	return isGamePaused(rejection) || rejection.type === COMMAND_REJECTIONS.UNAVAILABLE && rejection.cause === UNAVAILABILITY_CAUSES.INTERNAL;
}

export function commandRejectionMessage(rejection: CommandRejection): string {
	switch (rejection.type) {
		case COMMAND_REJECTIONS.LEVEL: return i18n.t("app:requirements.level", { level: rejection.requiredLevel });
		case COMMAND_REJECTIONS.LOCATION: return i18n.t("app:requirements.location");
		case COMMAND_REJECTIONS.ORACLE: return i18n.t("app:requirements.oracle");
		case COMMAND_REJECTIONS.GUILD: return i18n.t("app:requirements.guild");
		case COMMAND_REJECTIONS.GUILD_ROLE: return i18n.t("app:requirements.guildRole", { role: i18n.t(`app:guild.requiredRoles.${rejection.role}`) });
		case COMMAND_REJECTIONS.DEBT: return plainStory(i18n.t("error:moneyFrozenByDebt", { debt: rejection.debt }));
		case COMMAND_REJECTIONS.UNAVAILABLE: return plainStory(i18n.t(UNAVAILABILITY_TEXTS[rejection.cause]));
		default: return effectRejectionMessage(rejection);
	}
}

/** Any alteration still running, which Core answers commands requiring no effect with. */
export function activeEffect(profile: ProfileRes): PlayerEffect | null {
	const { effect } = profile;
	return effect.effect !== "none" && effect.hasTimeDisplay && !effect.healed ? effect : null;
}

/** A refusal the screen already knows about, worded as Core would answer the tap. */
export function rejectionLock(rejection: CommandRejection): Lock {
	return { reason: commandRejectionMessage(rejection) };
}

export function effectLock(effect: PlayerEffect): Lock {
	return rejectionLock({
		type: COMMAND_REJECTIONS.EFFECT, currentEffectId: effect.effect, remainingTime: effect.timeLeft
	});
}
