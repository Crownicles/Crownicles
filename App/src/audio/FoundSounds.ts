import {
	GAME_NOTICES, GameNotice, RECEIVED_PET_PLACES
} from "ws-packets/src/fromServer/common/GameNoticeRes";
import { ItemRarity } from "ws-packets/src/objects/ItemRarity";
import type { Sound } from "@/src/audio/Sounds";

/** The tune of a rare find, a thing or a beast alike; nothing below epic has one. */
function tuneOfRarity(rarity: number): Sound | null {
	if (rarity >= ItemRarity.MYTHICAL) {
		return "foundMythical";
	}
	if (rarity >= ItemRarity.LEGENDARY) {
		return "foundLegendary";
	}
	return rarity >= ItemRarity.EPIC ? "foundEpic" : null;
}

export function soundOfFoundItem(rarity: number): Sound {
	return tuneOfRarity(rarity) ?? "unlocked";
}

/** A beast which stays is good news, and all the more a rare one; one there was no room for is only told. */
export function soundOfNotice(notice: GameNotice): Sound {
	if (notice.type !== GAME_NOTICES.PET_RECEIVED || notice.place === RECEIVED_PET_PLACES.NOWHERE) {
		return "notice";
	}
	return tuneOfRarity(notice.petRarity ?? ItemRarity.BASIC) ?? "success";
}
