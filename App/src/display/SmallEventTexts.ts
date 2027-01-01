import { KarmaTier } from "ws-packets/src/objects/Karma";
import { Scenery } from "ws-packets/src/objects/Scenery";
import {
	ARMOR_LOOKS, ArmorLook, ShownGear, WEAPON_LOOKS, WeaponLook
} from "ws-packets/src/objects/ShownGear";
import {
	pickAny, pickStable
} from "@/src/translations/RandomTranslation";
import { i18n } from "@/src/translations/i18n";
import { pluralSuffix } from "@/src/translations/i18nLoader";
import { joinParagraphs } from "@/src/display/Paragraphs";

type TextOptions = Record<string, unknown>;

/** What surrounds the player, absent outside the continent: only the texts true everywhere are told then. */
export type Sceneries = readonly Scenery[] | undefined;

/**
 * What a story telling the equipment of the player needs: it names it through `smallEvents:gear`, where
 * `$t(smallEvents:gear.draw.{{weaponLook}})` is a drawn blade or raised fists.
 */
export function gearParams(gear: ShownGear | undefined): {
	weaponLook: WeaponLook; armorLook: ArmorLook;
} {
	return {
		weaponLook: gear?.weapon ?? WEAPON_LOOKS.ODD, armorLook: gear?.armor ?? ARMOR_LOOKS.ODD
	};
}

/** The key of the variant i18next picks for a context and a count, the plain key when the text has no variant. */
function variantKey(key: string, {
	context, count
}: TextOptions): string {
	const contexts = context ? [`_${context}`, ""] : [""];
	const zero = count === 0 ? ["_zero"] : [];
	const counts = typeof count === "number" ? zero.concat(pluralSuffix(count), "") : [""];
	return contexts
		.flatMap(contextSuffix => counts.map(countSuffix => `${key}${contextSuffix}${countSuffix}`))
		.find(variant => i18n.exists(`smallEvents:${variant}`)) ?? key;
}

/** The texts written for one scenery, filed under the key of the common ones and their variant followed by its name. */
function sceneryTexts(key: string, scenery: Scenery, options: TextOptions): string[] {
	const path = `smallEventsSceneries:${variantKey(key, options)}.${scenery}`;
	return i18n.exists(path) ? i18n.tArray(path, options) : [];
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
	id: string; sceneries?: Scenery[]; gear?: ShownGear;
};

export function promptText(key: string, prompt: SmallEventPrompt, options: TextOptions = {}): string {
	return pickStable(smallEventTexts(key, prompt.sceneries, options), [prompt.id, key]);
}

export function smallEventIntro(sceneries?: Sceneries): string {
	return anySmallEventText("intro", sceneries);
}

type KarmaChange = {
	karma?: number; karmaTier?: KarmaTier;
};

/** What people think of the player once their karma changed, to put after the way it changed; empty when nobody told it. */
export function karmaReputation({
	karma, karmaTier
}: KarmaChange): string {
	return karma && karmaTier ? i18n.t(`smallEvents:karmaReputation.${karma > 0 ? "up" : "down"}.${karmaTier}`, { defaultValue: "" }) : "";
}

/** Adds to a story whether it improves or worsens the karma of the player, never by how much, and what people think of them now. */
export function withKarmaTrend(story: string, change: KarmaChange): string {
	if (!change.karma) {
		return story;
	}
	const trend = change.karma > 0 ? "up" : "down";
	const reputation = karmaReputation(change);
	return joinParagraphs([
		story,
		reputation
			? i18n.t(`smallEvents:karmaTrendWithReputation.${trend}`, { reputation })
			: i18n.t(`smallEvents:karmaTrend.${trend}`)
	]);
}
