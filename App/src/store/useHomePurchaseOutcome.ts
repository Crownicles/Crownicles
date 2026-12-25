import {
	useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { HomePurchaseRes } from "ws-packets/src/fromServer/home/HomePurchaseRes";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import {
	PromisedHome, takePromisedHome
} from "@/src/store/PromisedHome";

export type HomePurchase = {
	packet: HomePurchaseRes;

	/** What the notary said of the home before the purchase, which the server does not repeat after it. */
	home?: PromisedHome;
};
type HomePurchaseState = {
	outcome: HomePurchase | null; clear: () => void;
};

/** A home or an apartment just bought at the notary, celebrated until the player moves on. */
export function useHomePurchaseOutcome(): HomePurchaseState {
	const [outcome, setOutcome] = useState<HomePurchase | null>(null);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<HomePurchaseRes>(HomePurchaseRes.wireName, packet => {
		const home = takePromisedHome();
		setOutcome({
			packet, ...home ? { home } : {}
		});
		queryClient.invalidateQueries({ queryKey: gameKey(GAME_ENTITIES.PROFILE) }).catch(console.error);
	}), [queryClient]);
	return {
		outcome, clear: (): void => setOutcome(null)
	};
}
