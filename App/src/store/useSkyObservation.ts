import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { SkyObserveReq } from "ws-packets/src/fromClient/SkyObserveReq";
import { SkyObserveRes } from "ws-packets/src/fromServer/sky/SkyObserveRes";
import { InventoryRes } from "ws-packets/src/fromServer/inventory/InventoryRes";
import { SPECIAL_ITEMS } from "ws-packets/src/objects/SpecialItem";
import { GameClient } from "@/src/networking/GameClient";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { useGameMutation } from "@/src/store/useGameMutation";
import { i18n } from "@/src/translations/i18n";

export type SkyObservationState = {

	/** Whether the player is at their telescope, from the moment they ask until they put it away. */
	watching: boolean;

	/** What the sky showed, null while the server has not answered. */
	sky: SkyObserveRes | null;

	/** Why the sky could not be observed, null when it was. */
	message: string | null;
	observe: () => void;
	stop: () => void;
};

/** The telescope is kept with the talismans: nothing offers to observe the sky before the astronomer gave it. */
export function ownsTelescope(inventory: Pick<InventoryRes, "specialItems">): boolean {
	return inventory.specialItems?.includes(SPECIAL_ITEMS.TELESCOPE) ?? false;
}

/** Looks at the sky through the telescope. An observation pays, moves the sky notebook forward and may color the pet. */
export function useSkyObservation(): SkyObservationState {
	const queryClient = useQueryClient();
	const [watching, setWatching] = useState(false);
	const [sky, setSky] = useState<SkyObserveRes | null>(null);
	const {
		message, submit
	} = useGameMutation(async (request: SkyObserveReq): Promise<string | null> => {
		const answer = await GameClient.request(request, SkyObserveRes);
		if (answer.kind === "rejected") {
			return commandRejectionMessage(answer.packet.rejection);
		}
		if (answer.kind !== "answer") {
			return i18n.t("app:common.connectionError");
		}
		setSky(answer.packet);
		if (answer.packet.observation) {
			await Promise.all([
				GAME_ENTITIES.PROFILE,
				GAME_ENTITIES.MISSIONS,
				GAME_ENTITIES.PET,
				GAME_ENTITIES.APP_STATE
			]
				.map(entity => queryClient.invalidateQueries({ queryKey: gameKey(entity) })));
		}
		return null;
	});
	return {
		watching,
		sky,
		message,
		observe: (): void => {
			setSky(null);
			setWatching(true);
			submit(makeFromClientPacket(SkyObserveReq, {})).catch(console.error);
		},
		stop: (): void => setWatching(false)
	};
}
