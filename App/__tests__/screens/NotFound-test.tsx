import { render } from "@testing-library/react-native";
import NotFoundScreen from "@/app/+not-found";

const mockRouter = {
	dismissTo: jest.fn(), replace: jest.fn(), push: jest.fn()
};
jest.mock("expo-router", () => ({
	useRouter: (): object => mockRouter, useFocusEffect: (effect: () => void): void => effect()
}));

describe("unknown route", () => {
	it("goes back to the app already open, never to a second one laid over it (#5303)", async () => {
		await render(<NotFoundScreen />);
		expect(mockRouter.dismissTo).toHaveBeenCalledWith("/");
		expect(mockRouter.replace).not.toHaveBeenCalled();
		expect(mockRouter.push).not.toHaveBeenCalled();
	});
});
