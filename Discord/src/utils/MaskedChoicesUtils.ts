import { Language } from "../../../Lib/src/Language";
import { StringUtils } from "./StringUtils";

/**
 * Translation key of the confusion texts that replace a masked choice
 */
const MASKED_CHOICES_KEY = "models:alterations.maskedChoices";

/**
 * The label of a choice as the player reads it: when their affection masks the choices of the events, a confusion text
 * replaces it. The caller keeps the emoji of the choice next to this label, so the player can still pick one
 * @param label - The label of the choice, already translated
 * @param choicesMasked - The flag Core sends in the data of the collector
 * @param lng
 * @param maskedLabelsKey - Key of the confusion texts, for a choice that is a whole sentence of the event (the question of Limoges)
 */
export function getChoiceLabel(label: string, choicesMasked: boolean | undefined, lng: Language, maskedLabelsKey = MASKED_CHOICES_KEY): string {
	return choicesMasked ? StringUtils.getRandomTranslation(maskedLabelsKey, lng) : label;
}
