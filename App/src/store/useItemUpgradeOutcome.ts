import {
	useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ItemUpgradeRes } from "ws-packets/src/fromServer/report/ItemUpgradeRes";
import { ItemUpgradeGain } from "ws-packets/src/fromServer/collectors/families/CityCollectors";
import {
	announcedUpgrade, gainOf
} from "@/src/store/AnnouncedUpgrade";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

export type ItemUpgrade = {
	packet: ItemUpgradeRes;

	/** What the craftsman announced before the work. */
	gain?: ItemUpgradeGain;
};
type ItemUpgradeState = {
	outcome: ItemUpgrade | null; clear: () => void;
};

/** A weapon or an armor just raised a level, celebrated until the player moves on. */
export function useItemUpgradeOutcome(): ItemUpgradeState {
	const [outcome, setOutcome] = useState<ItemUpgrade | null>(null);
	const queryClient = useQueryClient();
	useEffect(() => WebSocketClient.getInstance().registerPushedPacketHandler<ItemUpgradeRes>(ItemUpgradeRes.wireName, packet => {
		const gain = gainOf(packet, announcedUpgrade.take());
		setOutcome({
			packet, ...gain ? { gain } : {}
		});
		for (const entity of [GAME_ENTITIES.PROFILE, GAME_ENTITIES.INVENTORY]) {
			queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(console.error);
		}
	}), [queryClient]);
	return {
		outcome, clear: (): void => setOutcome(null)
	};
}
