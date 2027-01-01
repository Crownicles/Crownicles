import { renderHook } from "@testing-library/react-native";
import { useKeptScroll } from "@/src/store/useKeptScroll";

describe("useKeptScroll", () => {
	it("resumes where the player left for an errand, once", async () => {
		const town = await renderHook(() => useKeptScroll("26"));
		expect(town.result.current.initialOffset).toBe(0);
		town.result.current.onOffset(420);
		town.result.current.keep();
		await town.unmount();

		const back = await renderHook(() => useKeptScroll("26"));
		expect(back.result.current.initialOffset).toBe(420);
		await back.unmount();

		const later = await renderHook(() => useKeptScroll("26"));
		expect(later.result.current.initialOffset).toBe(0);
		await later.unmount();
	});

	it("starts another place from the top", async () => {
		const town = await renderHook(() => useKeptScroll("26"));
		town.result.current.onOffset(420);
		town.result.current.keep();
		await town.unmount();

		const elsewhere = await renderHook(() => useKeptScroll("41"));
		expect(elsewhere.result.current.initialOffset).toBe(0);
	});
});
