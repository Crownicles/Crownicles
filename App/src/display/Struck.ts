import { i18n } from "@/src/translations/i18n";

/** Discord's mark around a figure the player's level holds back, always written before the one that counts. */
const STRUCK = /~~([^~]+)~~/gu;
const STRUCK_THEN_KEPT = /~~([^~]+)~~ ([^ ]+)/gu;

/** A figure held back by the player's level: in full and struck out, then what it is worth. */
export function heldBack(full: string, value: string): string {
	return `~~${full}~~ ${value}`;
}

export type StruckPart = {
	text: string; struck: boolean;
};

export function struckParts(text: string): StruckPart[] {
	return text.split(STRUCK).map((part, order) => ({
		text: part, struck: order % 2 === 1
	}))
		.filter(part => part.text !== "");
}

/** A screen reader says nothing of a struck-out figure: both are told in words. */
export function spokenStruck(text: string): string {
	return text.replace(STRUCK_THEN_KEPT, (_match, full: string, value: string) => i18n.t("app:inventory.heldBack", {
		full, value
	}));
}
