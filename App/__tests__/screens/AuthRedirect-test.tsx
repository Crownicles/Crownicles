import { render } from "@testing-library/react-native";
import AuthRedirect from "@/app/auth";
import { signInReturned } from "@/src/authentication/InterruptedSignIn";

const mockRouter = {
	canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn()
};

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
	useRouter: (): typeof mockRouter => mockRouter, useLocalSearchParams: (): object => mockParams
}));
jest.mock("@/src/authentication/InterruptedSignIn", () => ({ signInReturned: jest.fn() }));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn() }));

describe("sign-in redirect screen", () => {
	beforeEach(() => jest.clearAllMocks());

	it("gives the screen back to the one that started the sign-in", async () => {
		mockRouter.canGoBack.mockReturnValue(true);
		await render(<AuthRedirect />);
		expect(mockRouter.back).toHaveBeenCalledTimes(1);
		expect(mockRouter.replace).not.toHaveBeenCalled();
	});

	it("keeps the answer for a sign-in nobody awaits any more", async () => {
		mockParams = {
			state: "state", code: "code", session_state: "other"
		};
		await render(<AuthRedirect />);
		expect(signInReturned).toHaveBeenCalledWith({
			state: "state", code: "code"
		});
	});

	it("opens the app when the redirect is all there is", async () => {
		mockRouter.canGoBack.mockReturnValue(false);
		await render(<AuthRedirect />);
		expect(mockRouter.replace).toHaveBeenCalledWith("/");
		expect(mockRouter.back).not.toHaveBeenCalled();
	});
});
