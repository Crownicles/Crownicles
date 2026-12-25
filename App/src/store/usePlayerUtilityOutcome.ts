import {
	useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PlayerUtilityRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { PlayerUtilityOutcome } from "ws-packets/src/objects/PlayerUtility";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { utilityRefusal } from "@/src/collectors/PlayerUtilityCollector";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

type UtilityOutcomeState = {
	outcome: PlayerUtilityOutcome | null; clear: () => void;
};
export function usePlayerUtilityOutcome(): UtilityOutcomeState {
	const [outcome, setOutcome] = useState<PlayerUtilityOutcome | null>(null);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<PlayerUtilityRes>(PlayerUtilityRes.wireName, (packet, { answersRequest }) => {
		// The screen that asked shows the refusal where the player made the request.
		if (answersRequest && utilityRefusal(packet.outcome) !== null) {
			return;
		}
		if (packet.outcome.type === "error" || packet.outcome.type === "money") {
			setOutcome(packet.outcome);
			return;
		}

		// Resting some more is told by the death screen, which the player has not left.
		if (packet.outcome.type === "respawnWait") {
			return;
		}
		setOutcome(packet.outcome);

		// Whatever was asked while down was refused, and the refusal kept as an answer: everything is asked again.
		if (packet.outcome.type === "respawn") {
			queryClient.invalidateQueries().catch(console.error);
			return;
		}
		for (const entity of [
			GAME_ENTITIES.PROFILE,
			GAME_ENTITIES.REPORT,
			GAME_ENTITIES.MISSIONS,
			GAME_ENTITIES.MAP,
			GAME_ENTITIES.GUILD
		]) { queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error); }
	}), [queryClient]);
	return {
		outcome, clear: (): void => setOutcome(null)
	};
}
