import { TOptions } from "i18next";
import { i18n } from "@/src/translations/i18n";

function stableStringHash(value: string): number {
	let hash = 0;
	for (const character of value) {
		hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
	}
	return hash;
}

/** How one text is chosen among those written for the same moment. */
type TextPicker = (texts: readonly string[], subject: string) => string;

/** Always the same text for the same subject, so a screen never flickers between wordings. */
export const pickStable: TextPicker = (texts, subject) => texts[stableStringHash(subject) % texts.length];

/** Any text, as Discord does for a message that is told only once. */
export const pickAny: TextPicker = texts => texts[Math.floor(Math.random() * texts.length)];

function pickTranslation(pick: TextPicker, key: string, options: TOptions): string {
	const translations = i18n.tArray(key, options);
	return translations.length === 0 ? i18n.t(key, options) : pick(translations, `${key}:${JSON.stringify(options)}`);
}

/** Picks one of the written variants, always the same one for the same subject. */
export function randomTranslation(key: string, options: TOptions = {}): string {
	return pickTranslation(pickStable, key, options);
}

/** Picks any written variant. */
export function anyTranslation(key: string, options: TOptions = {}): string {
	return pickTranslation(pickAny, key, options);
}
