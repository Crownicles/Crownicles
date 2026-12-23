import { Scenery } from "ws-packets/src/objects/Scenery";
import {
	pickAny, pickStable
} from "@/src/translations/RandomTranslation";
import { i18n } from "@/src/translations/i18n";
import { joinParagraphs } from "@/src/display/Paragraphs";

type TextOptions = Record<string, unknown>;

/** What surrounds the player, absent outside the continent: only the texts true everywhere are told then. */
export type Sceneries = readonly Scenery[] | undefined;

/** The texts written for one scenery, filed under the key of the common ones and their variant followed by its name. */
function sceneryTexts(key: string, scenery: Scenery, options: TextOptions): string[] {
	const candidates = [`${key}_${options.context}.${scenery}`, `${key}.${scenery}`].map(path => `smallEventsSceneries:${path}`);
	const written = candidates.find(path => i18n.exists(path));
	return written ? i18n.tArray(written, options) : [];
}

/** Every text the moment can be told with: those true everywhere, then those written for what surrounds the player. */
function smallEventTexts(key: string, sceneries: Sceneries, options: TextOptions): string[] {
	const common = i18n.tArray(`smallEvents:${key}`, options);
	return [
		...common.length === 0 ? [i18n.t(`smallEvents:${key}`, options)] : common,
		...(sceneries ?? []).flatMap(scenery => sceneryTexts(key, scenery, options))
	];
}

/** Any of the texts, for an outcome told once. */
export function anySmallEventText(key: string, sceneries: Sceneries, options: TextOptions = {}): string {
	return pickAny(smallEventTexts(key, sceneries, options), key);
}

/** The question a small event asks: its texts are drawn once for each question, however many times it is displayed. */
export type SmallEventPrompt = {
	id: string; sceneries?: Scenery[];
};

export function promptText(key: string, prompt: SmallEventPrompt, options: TextOptions = {}): string {
	return pickStable(smallEventTexts(key, prompt.sceneries, options), [prompt.id, key]);
}

export function smallEventIntro(sceneries?: Sceneries): string {
	return anySmallEventText("intro", sceneries);
}

/** Adds to a story whether it improves or worsens the karma of the player, never by how much. */
export function withKarmaTrend(story: string, karma: number | undefined): string {
	return karma ? joinParagraphs([story, i18n.t(`smallEvents:karmaTrend.${karma > 0 ? "up" : "down"}`)]) : story;
}
