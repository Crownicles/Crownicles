import {
	act, renderHook
} from "@testing-library/react-native";
import {
	CityNavigationItem, useCityNavigation
} from "@/src/collectors/CityCollector";

jest.mock("expo-router", () => ({ useRouter: (): { push: jest.Mock } => ({ push: jest.fn() }) }));

function item(view: CityNavigationItem["view"]): CityNavigationItem {
	return {
		kind: "navigation", key: view, view, iconPath: "", title: view
	};
}

describe("city navigation", () => {
	it("goes back from a home room to the home, then to the city", async () => {
		const { result } = await renderHook(() => useCityNavigation());
		await act(() => result.current.navigate(item("home")));
		await act(() => result.current.navigate(item("homeUpgrade")));
		expect(result.current.submenu).toBe("homeUpgrade");

		// The home stays drawn under the page which slides over it, then away from it.
		expect(result.current.steps.map(step => step.view)).toEqual(["home", "homeUpgrade"]);
		await act(() => result.current.back());
		expect(result.current.submenu).toBe("home");
		await act(() => result.current.back());
		expect(result.current.submenu).toBeNull();
	});

	it("does not go back to the care page once there is nothing left to treat", async () => {
		const {
			result, rerender
		} = await renderHook(({ careNeeded }: { careNeeded: boolean }) => useCityNavigation(careNeeded), { initialProps: { careNeeded: true } });
		await act(() => result.current.navigate(item("care")));
		await act(() => result.current.navigate(item("inn")));
		const [, inn] = result.current.steps;
		await rerender({ careNeeded: false });
		expect(result.current.submenu).toBe("inn");

		// Under another name, the inn would be a new page, and come in again.
		expect(result.current.steps.map(step => step.key)).toEqual([inn.key]);
		await act(() => result.current.back());
		expect(result.current.submenu).toBeNull();
		await act(() => result.current.navigate(item("blacksmith")));
		expect(result.current.submenu).toBe("blacksmith");
	});

	it("takes the place of the page shown when another one is entered from the city", async () => {
		const { result } = await renderHook(() => useCityNavigation());
		await act(() => result.current.enter(item("home")));
		await act(() => result.current.navigate(item("homeUpgrade")));
		expect(result.current.deep).toBe(true);
		await act(() => result.current.enter(item("blacksmith")));
		expect(result.current.submenu).toBe("blacksmith");
		expect(result.current.deep).toBe(false);
		await act(() => result.current.back());
		expect(result.current.submenu).toBeNull();
	});
});
