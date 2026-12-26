import {
	useCallback, useEffect, useState
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
	SellCancelRes, SellRes
} from "ws-packets/src/fromServer/inventory/SellRes";
import {
	DailyBonusCancelRes, DailyBonusCooldownRes, DailyBonusRes
} from "ws-packets/src/fromServer/inventory/DailyBonusRes";
import {
	DrinkRes, DrinkUselessRemedy
} from "ws-packets/src/fromServer/drink/DrinkRes";
import { DrinkCancel } from "ws-packets/src/fromServer/drink/DrinkCancel";
import { ItemRefusedRes } from "ws-packets/src/fromServer/inventory/ItemRefusedRes";
import { ItemFoundRes } from "ws-packets/src/fromServer/inventory/ItemFoundRes";
import {
	foundItemStore, useFoundItems
} from "@/src/store/FoundItemStore";
import {
	EquippedItem, equippedItemStore, useEquippedItem
} from "@/src/store/EquippedItemStore";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";

export type InventoryOutcome =
	| {
		kind: "sale"; packet: SellRes;
	}
	| {
		kind: "refused"; packet: ItemRefusedRes;
	}
	| {
		kind: "found"; packet: Pick<ItemFoundRes, "item">;
	}
	| {
		kind: "daily"; packet: DailyBonusRes;
	}
	| {
		kind: "drink"; packet: DrinkRes;
	}
	| {
		kind: "cooldown"; packet: DailyBonusCooldownRes;
	}
	| {
		kind: "equipped"; packet: EquippedItem;
	}
	| { kind: "uselessRemedy" };

type InventoryOutcomeState = {
	outcome: InventoryOutcome | null; clear: () => void;
};

export function useInventoryOutcome(): InventoryOutcomeState {
	const [outcome, setOutcome] = useState<InventoryOutcome | null>(null);
	const clear = useCallback((): void => setOutcome(null), []);
	const queryClient = useQueryClient();
	useEffect(() => {
		const client = WebSocketClient.getInstance();
		const refresh = (): void => {
			for (const entity of [
				GAME_ENTITIES.PROFILE,
				GAME_ENTITIES.INVENTORY,
				GAME_ENTITIES.REPORT
			]) {
				queryClient.invalidateQueries({ queryKey: gameKey(entity) }).catch(error => console.error("Failed to refresh inventory outcome:", error));
			}
		};
		const receive = (result: InventoryOutcome): void => {
			setOutcome(result);
			if (result.kind !== "cooldown") {
				refresh();
			}
		};
		const refreshAfterCancellation = (): void => {
			queryClient.invalidateQueries({ queryKey: gameKey(GAME_ENTITIES.REPORT) }).catch(error => console.error("Failed to resume report:", error));
		};
		const unregister = [
			client.registerPushedPacketHandler<SellRes>(SellRes.wireName, packet => receive({
				kind: "sale", packet
			})),
			client.registerPushedPacketHandler<ItemRefusedRes>(ItemRefusedRes.wireName, packet => receive({
				kind: "refused", packet
			})),

			// The find itself waits in its own store, for the story that brought it or for a toast.
			client.registerPushedPacketHandler<ItemFoundRes>(ItemFoundRes.wireName, packet => {
				if (packet.kept) {
					refresh();
				}
			}),
			client.registerPushedPacketHandler<DailyBonusRes>(DailyBonusRes.wireName, packet => receive({
				kind: "daily", packet
			})),
			client.registerPushedPacketHandler<DrinkRes>(DrinkRes.wireName, packet => receive({
				kind: "drink", packet
			})),
			client.registerPushedPacketHandler<DailyBonusCooldownRes>(DailyBonusCooldownRes.wireName, packet => receive({
				kind: "cooldown", packet
			})),
			client.registerPushedPacketHandler(DrinkUselessRemedy.wireName, (_packet, { answersRequest }) => {
				// The inventory says it where the drink was asked for; only a remedy picked from the menu has nowhere else to answer.
				if (!answersRequest) {
					receive({ kind: "uselessRemedy" });
				}
			}),
			client.registerPushedPacketHandler(SellCancelRes.wireName, refreshAfterCancellation),
			client.registerPushedPacketHandler(DrinkCancel.wireName, refreshAfterCancellation),
			client.registerPushedPacketHandler(DailyBonusCancelRes.wireName, refreshAfterCancellation)
		];
		return (): void => {
			unregister.forEach(stop => stop());
		};
	}, [queryClient]);
	return {
		outcome, clear
	};
}

/** An item found outside any story, at the shop for one, is said in passing; an event names its own. */
export function useFoundItemOutcome(telling: boolean): InventoryOutcomeState {
	const [item] = useFoundItems();
	return {
		outcome: item && !telling
			? {
				kind: "found", packet: { item }
			}
			: null,
		clear: foundItemStore.dismiss
	};
}

/** An item put on from the reserve: what it changed is said in passing. */
export function useEquippedItemOutcome(): InventoryOutcomeState {
	const equipped = useEquippedItem();
	return {
		outcome: equipped
			? {
				kind: "equipped", packet: equipped
			}
			: null,
		clear: equippedItemStore.dismiss
	};
}
