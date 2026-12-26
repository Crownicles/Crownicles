import { ReactNode } from "react";
import {
	act, renderHook
} from "@testing-library/react-native";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";
import { PlayerUtilityRes } from "ws-packets/src/fromServer/common/PlayerUtilityRes";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { usePlayerUtilityOutcome } from "@/src/store/usePlayerUtilityOutcome";

describe("player utility outcome", () => {
	it("asks everything again after a respawn, as the answers refused while down were kept (#5292)", async () => {
		const registration = jest.spyOn(WebSocketClient.getInstance(), "registerPushedPacketHandler");
		const client = new QueryClient({ defaultOptions: { queries: {
			retry: false, gcTime: Infinity, staleTime: Infinity
		} } });
		client.setQueryData(gameKey(GAME_ENTITIES.INVENTORY), { kind: "rejected" });
		const wrapper = ({ children }: { children: ReactNode }): ReactNode => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
		await renderHook(() => usePlayerUtilityOutcome(), { wrapper });
		const handler = registration.mock.calls.find(([name]) => name === PlayerUtilityRes.wireName)![1];
		registration.mockRestore();
		expect(client.getQueryState(gameKey(GAME_ENTITIES.INVENTORY))?.isInvalidated).toBe(false);

		await act(async () => handler(Object.assign(new PlayerUtilityRes(), { outcome: { type: "respawn" } }), { answersRequest: true }));

		expect(client.getQueryState(gameKey(GAME_ENTITIES.INVENTORY))?.isInvalidated).toBe(true);
	});
});
