import {
	render, RenderResult
} from "@testing-library/react-native";
import PetPageScreen from "@/app/(protected)/(tabs)/pet/[page]";

let mockStatus: "ready" | "empty" = "ready";
let mockFocused = true;
const mockClose = jest.fn();
jest.mock("expo-router", () => ({
	useLocalSearchParams: (): object => ({ page: "sell" }), useIsFocused: (): boolean => mockFocused
}));
jest.mock("@/src/store/useKnownPet", () => ({ useOwnPet: (): object => ({
	status: mockStatus, data: { pet: {} }
}) }));
jest.mock("@/src/navigation/TabPages", () => ({ useLeaveTabPage: (): jest.Mock => mockClose }));
jest.mock("@/src/components/PetSale", () => ({ PetSale: (): null => null }));
jest.mock("@/src/components/PetNickname", () => ({ PetNickname: (): null => null }));
jest.mock("@/src/components/GameQueryContent", () => ({ GameQueryContent: (): null => null }));
jest.mock("@/src/design/DetailScreen", () => ({ DetailScreen: ({ children }: { children: object }): object => children }));

async function show(view: RenderResult, status: typeof mockStatus, focused: boolean): Promise<void> {
	mockStatus = status;
	mockFocused = focused;
	await view.rerender(<PetPageScreen />);
}

describe("the sale page once the pet is gone", () => {
	beforeEach(() => {
		mockClose.mockClear();
		mockStatus = "ready";
		mockFocused = true;
	});
	it("gives way to the pet's page, once", async () => {
		const view = await render(<PetPageScreen />);
		expect(mockClose).not.toHaveBeenCalled();
		await show(view, "empty", true);
		await show(view, "empty", true);
		expect(mockClose).toHaveBeenCalledTimes(1);
	});
	it("never moves a player who looks at another tab, and waits for them to come back", async () => {
		const view = await render(<PetPageScreen />);
		await show(view, "empty", false);
		expect(mockClose).not.toHaveBeenCalled();
		await show(view, "empty", true);
		expect(mockClose).toHaveBeenCalledTimes(1);
	});
	it("stays open for a player who had no pet to begin with", async () => {
		mockStatus = "empty";
		await render(<PetPageScreen />);
		expect(mockClose).not.toHaveBeenCalled();
	});
});
