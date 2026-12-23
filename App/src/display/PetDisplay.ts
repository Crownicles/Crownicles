import {
	OwnedPet, PetSex
} from "ws-packets/src/objects/OwnedPet";
import { ItemRarity } from "ws-packets/src/objects/ItemRarity";
import { i18n } from "@/src/translations/i18n";
import { anyTranslation } from "@/src/translations/RandomTranslation";
import { AppIcons } from "@/src/AppIcons";

const RARITY_RANGE = {
	MIN: ItemRarity.BASIC,
	MAX: ItemRarity.MYTHICAL
};

/**
 * i18next resolves the sex-dependent keys through a context, the same way the Discord client does.
 * @param sex
 */
function sexContext(sex: PetSex): string {
	return sex === "f" ? "female" : "male";
}

export function petIcon(pet: Pick<OwnedPet, "typeId" | "sex">): string {
	return AppIcons.getIcon(`pets.${pet.typeId}.${pet.sex === "f" ? "emoteFemale" : "emoteMale"}`);
}

export function petTypeName(pet: Pick<OwnedPet, "typeId" | "sex">): string {
	return i18n.t(`models:pets:${pet.typeId}`, { context: sexContext(pet.sex) });
}

export function petNickname(pet: OwnedPet): string {
	return pet.nickname ? pet.nickname : i18n.t("commands:pet.noNickname");
}

export function petName(pet: Pick<OwnedPet, "typeId" | "sex"> & { nickname?: string }): string {
	return pet.nickname || petTypeName(pet);
}

/** The mark of a pet which kept the colors of an aurora. */
export function iridescentMark(iridescent: boolean | undefined): string {
	return iridescent ? ` ${AppIcons.getIcon("other.iridescentPet")}` : "";
}

/** The name of a pet where it is introduced rather than quoted in a sentence, with the mark it may wear. */
export function petTitle(pet: OwnedPet): string {
	return petName(pet) + iridescentMark(pet.iridescent);
}

/** How the pet takes a caress, in one of the phrases Discord picks from, which call a pet without a nickname "your pet". */
export function caressReaction(pet: Pick<OwnedPet, "nickname">): string {
	return anyTranslation("commands:pet.petPhrases", { petName: pet.nickname || i18n.t("commands:pet.defaultPetName") });
}

/** The pet as game texts quote it: its emoji, then its nickname or its species. */
export function petShortField(pet: Pick<OwnedPet, "typeId" | "sex"> & { nickname?: string }): string {
	return i18n.t("commands:pet.shortPetField", {
		emote: petIcon(pet), name: petName(pet)
	});
}

export function petRarity(pet: Pick<OwnedPet, "rarity">): string {
	return i18n.t(`items:rarities.${Math.max(RARITY_RANGE.MIN, Math.min(pet.rarity, RARITY_RANGE.MAX))}`);
}

export function petSex(pet: OwnedPet): string {
	// This key is the odd one out: it is suffixed with the short sex, not the long one
	return i18n.t("commands:pet.sexDisplay", { context: pet.sex });
}

export function petMood(pet: OwnedPet): string {
	return i18n.t(`commands:pet.loveLevels.${pet.loveLevel}`, { context: sexContext(pet.sex) });
}
