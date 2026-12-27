import {
	useCallback, useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PetManagementRes } from "ws-packets/src/fromServer/pet/PetManagementRes";
import {
	PET_MANAGEMENT_ERRORS, PetManagementOutcome
} from "ws-packets/src/objects/PetManagement";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { petManagementRefusal } from "@/src/collectors/PetManagementOutcome";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

/** The other side of a sale ended it: nothing else would explain why it is gone. */
function endedByOther(outcome: PetManagementOutcome): boolean {
	return outcome.type === "error" && outcome.byOtherPlayer === true;
}

/** Backing out of a menu is not news: the player already knows they did it. */
function isWorthShowing(outcome: PetManagementOutcome): boolean {
	return outcome.type !== "error" || outcome.error !== PET_MANAGEMENT_ERRORS.CANCELLED || endedByOther(outcome);
}

type OutcomeState = {
	outcome: PetManagementOutcome | null; clear: () => void;
};
export function usePetManagementOutcome(): OutcomeState {
	const [outcome, setOutcome] = useState<PetManagementOutcome | null>(null);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<PetManagementRes>(PetManagementRes.wireName, (packet, { answersRequest }) => {
		// The screen that asked shows the refusal where the player made the request.
		if (answersRequest && !endedByOther(packet.outcome) && petManagementRefusal(packet.outcome) !== null) {
			return;
		}
		setOutcome(isWorthShowing(packet.outcome) ? packet.outcome : null);
		for (const entity of [
			GAME_ENTITIES.PET,
			GAME_ENTITIES.PROFILE,
			GAME_ENTITIES.SHELTER,
			GAME_ENTITIES.GUILD,
			GAME_ENTITIES.GUILD_DOMAIN,
			GAME_ENTITIES.GUILD_STORAGE,
			GAME_ENTITIES.MISSIONS,
			GAME_ENTITIES.REPORT
		]) { queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error); }
	}), [queryClient]);
	const clear = useCallback((): void => setOutcome(null), []);
	return {
		outcome, clear
	};
}
