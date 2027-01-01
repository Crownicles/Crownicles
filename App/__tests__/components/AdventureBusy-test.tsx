import {
	act, renderHook
} from "@testing-library/react-native";
import { useAdventureBusy } from "@/src/components/UnlockCelebration";
import { fightStore } from "@/src/store/FightStore";

jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: (): object => ({ open: [] }) }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

describe("the adventure being busy", () => {
	it("holds unlocks and toasts back while a fight covers the app, or they would play and vanish behind it", async () => {
		const { result } = await renderHook(() => useAdventureBusy());
		expect(result.current).toBe(false);

		await act(async () => fightStore.show());
		expect(result.current).toBe(true);

		await act(async () => fightStore.reset());
		expect(result.current).toBe(false);
	});
});
