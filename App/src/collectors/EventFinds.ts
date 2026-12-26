import { useEffect } from "react";
import {
	GameNotice, GAME_NOTICES, RECEIVED_PET_PLACES
} from "ws-packets/src/fromServer/common/GameNoticeRes";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import {
	soundOfFoundItem, soundOfNotice
} from "@/src/audio/FoundSounds";
import { Sounds } from "@/src/audio/Sounds";
import { itemDisplayName } from "@/src/collectors/CollectorLabels";
import {
	inventoryItemDetails, itemEmoji
} from "@/src/components/InventoryItemRow";
import {
	Effect, EFFECT_TONES
} from "@/src/design/Sections";
import { noticeText } from "@/src/display/GameNotices";
import {
	petIcon, petTypeName
} from "@/src/display/PetDisplay";
import {
	foundItemStore, useFoundItems
} from "@/src/store/FoundItemStore";
import {
	gameNoticeStore, useGameNotices
} from "@/src/store/GameNoticeStore";
import { i18n } from "@/src/translations/i18n";

export type PetNotice = Extract<GameNotice, { type: typeof GAME_NOTICES.PET_RECEIVED }>;

function isPetNotice(notice: GameNotice): notice is PetNotice {
	return notice.type === GAME_NOTICES.PET_RECEIVED;
}

/** A pet that comes along only needs its name; one sent to the shelter, turned away or iridescent has a word more to say. */
function petEffect(notice: PetNotice): Effect {
	const pet = {
		typeId: notice.petTypeId, sex: notice.petSex
	};
	const plain = notice.place === RECEIVED_PET_PLACES.PLAYER && !notice.iridescent;
	return {
		label: petTypeName(pet),
		value: "",
		detail: plain ? i18n.t("app:notices.petReceived") : noticeText(notice).subtitle,
		emoji: petIcon(pet),
		tone: notice.place === RECEIVED_PET_PLACES.NOWHERE ? EFFECT_TONES.NEUTRAL : EFFECT_TONES.GAIN
	};
}

function itemFindEffect(item: ItemWithDetails): Effect {
	const emoji = itemEmoji(item);
	return {
		label: itemDisplayName(item), value: "", detail: inventoryItemDetails(item), tone: EFFECT_TONES.GAIN, ...emoji ? { emoji } : {}
	};
}

/**
 * The pets and items an event brought. The server sends them right after the story, on their own: told with it,
 * the player reads what they found where the story leaves them, and nothing is left to announce afterwards.
 */
export function useEventFinds(): {
	finds: Effect[]; settle: () => void;
} {
	const pets = useGameNotices().filter(isPetNotice);
	const items = useFoundItems();

	// The toast this replaces played the tune of the find: it is heard as the find shows up in the story.
	const [heard] = [...pets.map(soundOfNotice), ...items.map(item => soundOfFoundItem(item.rarity))];
	useEffect(() => {
		if (heard) {
			Sounds.play(heard);
		}
	}, [heard]);
	return {
		finds: [...pets.map(petEffect), ...items.map(itemFindEffect)],
		settle: (): void => {
			gameNoticeStore.settle(pets);
			items.forEach(foundItemStore.dismiss);
		}
	};
}
