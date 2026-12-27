import { AppIcons } from "@/src/AppIcons";
import { i18n } from "@/src/translations/i18n";

/** Keeps the two figures together on a line; formatted numbers hold a narrower one. */
const NBSP = "\u00a0";

/** What a figure is worth to the player, then the full value their level still locks. */
const KEPT_THEN_LOCKED = /([^ \u00a0]+)\u00a0\(\S+\u00a0([^)]+)\)/gu;

/** The full value of a figure, locked until the player's level lets it through; written as on Discord. */
export function lockedFigure(full: string): string {
	// A server of before the lock does not send its emoji.
	return `(${AppIcons.getIconOrNull("unitValues.heldBack") ?? "🔒"}${NBSP}${full})`;
}

/** A figure held back by the player's level: what it is worth, then in full. */
export function heldBack(full: string, value: string): string {
	return `${value}${NBSP}${lockedFigure(full)}`;
}

/** A screen reader would only name a padlock: both figures are told in words. */
export function spokenHeldBack(text: string): string {
	return text.replace(KEPT_THEN_LOCKED, (_match, value: string, full: string) => i18n.t("app:inventory.heldBack", {
		full, value
	}));
}
