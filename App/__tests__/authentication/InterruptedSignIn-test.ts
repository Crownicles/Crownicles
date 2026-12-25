const mockStored = new Map<string, string>();
jest.mock("@/src/authentication/TokenStorage", () => ({
	readStoredToken: (key: string): Promise<string | null> => Promise.resolve(mockStored.get(key) ?? null),
	writeStoredToken: (key: string, value: string): Promise<void> => {
		mockStored.set(key, value);
		return Promise.resolve();
	},
	deleteStoredToken: (key: string): Promise<void> => {
		mockStored.delete(key);
		return Promise.resolve();
	}
}));

let mockAppAddress: string | null = null;
jest.mock("expo-linking", () => ({
	getLinkingURL: (): string | null => mockAppAddress,
	parse: (url: string): object => ({ queryParams: Object.fromEntries(new URL(url).searchParams) })
}));

type Subject = typeof import("@/src/authentication/InterruptedSignIn");

/** What the phone does when it closes the app: only the keychain is left. */
function startApp(): Subject {
	let subject!: Subject;
	jest.isolateModules(() => {
		subject = jest.requireActual<Subject>("@/src/authentication/InterruptedSignIn");
	});
	return subject;
}

const KEY = {
	state: "state", codeVerifier: "verifier"
};

describe("a sign-in the phone closed the app on", () => {
	beforeEach(() => {
		mockStored.clear();
		mockAppAddress = null;
	});
	afterEach(() => jest.restoreAllMocks());

	it("is finished once by the answer it was waiting for", async () => {
		await startApp().rememberSignIn(KEY);
		const app = startApp();
		app.signInReturned({
			state: "state", code: "code"
		});
		await expect(app.interruptedSignIn()).resolves.toEqual({ resume: {
			code: "code", codeVerifier: "verifier"
		} });
		expect(mockStored.size).toBe(0);
		await expect(app.interruptedSignIn()).resolves.toBeNull();
	});

	it("is finished by the address the phone reopened the app with, even when no screen received it", async () => {
		await startApp().rememberSignIn(KEY);
		mockAppAddress = "crownicles://auth?state=state&code=code";
		await expect(startApp().interruptedSignIn()).resolves.toEqual({ resume: {
			code: "code", codeVerifier: "verifier"
		} });
	});

	it("never trades the code of another request", async () => {
		await startApp().rememberSignIn(KEY);
		const app = startApp();
		app.signInReturned({
			state: "forged", code: "code"
		});
		await expect(app.interruptedSignIn()).resolves.toEqual({ resume: null });
	});

	it("waits for its answer when the player opens the app before going back to the browser", async () => {
		await startApp().rememberSignIn(KEY);
		const app = startApp();
		await expect(app.interruptedSignIn()).resolves.toEqual({ resume: null });
		const returned = jest.fn();
		app.onSignInReturned(returned);
		app.signInReturned({
			state: "state", code: "code"
		});
		expect(returned).toHaveBeenCalledTimes(1);
		await expect(app.interruptedSignIn()).resolves.toEqual({ resume: {
			code: "code", codeVerifier: "verifier"
		} });
		expect(mockStored.size).toBe(0);
	});

	it("is forgotten once its link can no longer be valid", async () => {
		await startApp().rememberSignIn(KEY);
		jest.spyOn(Date, "now").mockReturnValue(Date.now() + 30 * 60_000);
		const app = startApp();
		app.signInReturned({
			state: "state", code: "code"
		});
		await expect(app.interruptedSignIn()).resolves.toBeNull();
		expect(mockStored.size).toBe(0);
	});

	it("is left alone while the app that started it is still waiting", async () => {
		const app = startApp();
		await app.rememberSignIn(KEY);
		app.signInReturned({
			state: "state", code: "code"
		});
		await expect(app.interruptedSignIn()).resolves.toBeNull();
		expect(mockStored.size).toBe(1);
	});
});
