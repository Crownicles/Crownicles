import {
	useCallback, useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CityServiceRes } from "ws-packets/src/fromServer/report/CityServiceRes";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

type CityServiceState = {
	outcome: CityServiceRes | null; clear: () => void;
};

/** What the doctor, the notary or the royal blacksmith just did for the player, said over the city they stay in. */
export function useCityServiceOutcome(): CityServiceState {
	const [outcome, setOutcome] = useState<CityServiceRes | null>(null);
	const clear = useCallback((): void => setOutcome(null), []);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<CityServiceRes>(CityServiceRes.wireName, packet => {
		setOutcome(packet);
		for (const entity of [GAME_ENTITIES.PROFILE, GAME_ENTITIES.REPORT]) {
			queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error);
		}
	}), [queryClient]);
	return {
		outcome, clear
	};
}
