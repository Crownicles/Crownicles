import type { Sound } from "@/src/audio/Sounds";
import type { Effect } from "@/src/design/Sections";

/** The units whose loss or gain is heard, the most serious first. */
const SOUND_OF_UNIT: readonly {
	unit: string; tone: Effect["tone"]; sound: Sound;
}[] = [
	{
		unit: "lostHealth", tone: "loss", sound: "wound"
	},
	{
		unit: "money", tone: "gain", sound: "purse"
	},
	{
		unit: "lostMoney", tone: "loss", sound: "counter"
	}
];

/** A page of the journal is turned; when it hurts, pays or costs, that is what is heard instead. */
export function soundOfStory(effects: readonly Pick<Effect, "tone" | "unit">[]): Sound {
	return SOUND_OF_UNIT.find(({
		unit, tone
	}) => effects.some(effect => effect.unit === unit && effect.tone === tone))?.sound ?? "page";
}
