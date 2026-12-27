import {
	act, fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import React from "react";
import LoginScreen from "@/app/login";
import { AuthContext } from "@/src/authentication/AuthContext";
import { AuthStateEnum } from "@/src/authentication/AuthStateEnum";
import { AuthToken } from "@/src/authentication/AuthToken";
import { KeycloakAuth } from "@/src/authentication/KeycloakAuth";
import { KeycloakOAuth2Token } from "@/src/authentication/KeycloakOAuth2Token";
import {
	AUTH_FAILURES, AuthFailure
} from "@/src/authentication/AuthFailure";
import { interruptedSignIn } from "@/src/authentication/InterruptedSignIn";
import { accountDeletedStore } from "@/src/store/AccountDeletedStore";
import { fakeAuthState } from "@/src/testing/fakeAuthState";
import { AppIncompatibilityFailure } from "@/src/networking/RestApi";
import { APP_COMPATIBILITY_STATUSES } from "ws-packets/src/AppCompatibility";

const mockEnter = jest.fn().mockResolvedValue(undefined);
jest.mock("@/src/networking/RestApi", () => ({
	...jest.requireActual<typeof import("@/src/networking/RestApi")>("@/src/networking/RestApi"),
	RestApi: { checkAccountCollision: jest.fn(() => Promise.resolve({ collision: null })) }
}));

jest.mock("expo-router", () => ({ useRouter: (): object => ({ replace: jest.fn() }) }));
jest.mock("@/src/authentication/TokenStorage", () => ({
	readStoredToken: jest.fn().mockResolvedValue(null),
	writeStoredToken: jest.fn().mockResolvedValue(undefined),
	deleteStoredToken: jest.fn().mockResolvedValue(undefined)
}));
jest.mock("@/src/authentication/InterruptedSignIn", () => ({
	interruptedSignIn: jest.fn().mockResolvedValue(null), onSignInReturned: jest.fn(() => (): void => undefined)
}));
jest.mock("@/src/authentication/KeycloakAuth", () => ({
	IDENTITY_PROVIDERS: { DISCORD: "discord" },
	KeycloakAuth: {
		login: jest.fn(), register: jest.fn(), exchangeCode: jest.fn()
	}
}));
jest.mock("@/src/networking/WebSocketClient", () => ({ WebSocketClient: { getInstance: (): object => ({ registerPushedPacketHandler: (): () => void => (): void => undefined }) } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

async function renderLogin(state: AuthStateEnum = AuthStateEnum.NO_TOKEN): Promise<void> {
	const value = fakeAuthState({
		state, enter: mockEnter, accessToken: jest.fn().mockResolvedValue(null)
	});

	await render(<AuthContext.Provider value={value}><LoginScreen /></AuthContext.Provider>);
}

describe("login screen", () => {
	beforeEach((): void => {
		jest.clearAllMocks();
		mockEnter.mockResolvedValue(undefined);
		jest.mocked(KeycloakAuth.login).mockRejectedValue(new AuthFailure(AUTH_FAILURES.CANCELLED, "dismiss"));
		jest.mocked(KeycloakAuth.register).mockRejectedValue(new AuthFailure(AUTH_FAILURES.CANCELLED, "dismiss"));
	});

	it("offers a new adventure first without assuming a Discord account", async () => {
		await renderLogin();
		expect(screen.getByText("app:auth.welcome")).toBeTruthy();
		expect(screen.getByText("app:auth.createAccount")).toBeTruthy();
		expect(screen.getByText("app:auth.alreadyHaveAccount")).toBeTruthy();
		expect(screen.queryByText("app:auth.withDiscord")).toBeNull();
		expect(screen.getAllByRole("button")[0]).toBe(screen.getByRole("button", { name: "app:auth.createAccount" }));
		expect(KeycloakAuth.login).not.toHaveBeenCalled();
		expect(KeycloakAuth.register).not.toHaveBeenCalled();
	});

	it("finishes the sign-in the phone closed the app on", async () => {
		jest.mocked(interruptedSignIn).mockResolvedValueOnce({ resume: {
			code: "code", codeVerifier: "verifier"
		} });
		jest.mocked(KeycloakAuth.exchangeCode).mockResolvedValue({
			access_token: "a", refresh_token: "r", expires_in: 300, refresh_expires_in: 0
		} as KeycloakOAuth2Token);
		await renderLogin();
		await waitFor(() => expect(mockEnter).toHaveBeenCalledTimes(1));
		expect(KeycloakAuth.exchangeCode).toHaveBeenCalledWith("code", "verifier");
		expect(screen.queryByText("app:auth.interrupted.title")).toBeNull();
	});

	it("explains an interrupted sign-in and leads to the account that already exists", async () => {
		jest.mocked(interruptedSignIn).mockResolvedValueOnce({ resume: null });
		await renderLogin();
		await waitFor(() => expect(screen.getByText("app:auth.interrupted.title")).toBeTruthy());
		expect(screen.getByText("app:auth.withAccount")).toBeTruthy();
		expect(screen.queryByText("app:auth.createAccount")).toBeNull();
	});

	it("explains it too when its code no longer serves", async () => {
		jest.mocked(interruptedSignIn).mockResolvedValueOnce({ resume: {
			code: "old", codeVerifier: "verifier"
		} });
		jest.mocked(KeycloakAuth.exchangeCode).mockRejectedValue(new AuthFailure(AUTH_FAILURES.UNREACHABLE, "400"));
		await renderLogin();
		await waitFor(() => expect(screen.getByText("app:auth.interrupted.title")).toBeTruthy());
		expect(screen.queryByText("app:auth.loginFailed")).toBeNull();
		expect(mockEnter).not.toHaveBeenCalled();
	});

	it("tells a player whose account was just deleted, until they sign in again", async () => {
		accountDeletedStore.announce();
		await renderLogin();
		expect(screen.getByText("app:auth.accountDeleted")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:auth.createAccount"));
		expect(screen.queryByText("app:auth.accountDeleted")).toBeNull();
	});

	it("allows correcting the entry choice without opening authentication", async () => {
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		expect(screen.getByText("app:auth.withAccount")).toBeTruthy();
		expect(screen.getByText("app:auth.withDiscord")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:common.back"));
		expect(screen.getByText("app:auth.welcome")).toBeTruthy();
		expect(screen.getByText("app:auth.createAccount")).toBeTruthy();
		expect(KeycloakAuth.login).not.toHaveBeenCalled();
		expect(KeycloakAuth.register).not.toHaveBeenCalled();
	});

	it("sends the Discord way straight to its provider, skipping the Keycloak picker", async () => {
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));

		await waitFor(() => expect(KeycloakAuth.login).toHaveBeenCalledWith("discord"));
		expect(KeycloakAuth.login).toHaveBeenCalledTimes(1);
	});

	it("leaves the choice to Keycloak for a Crownicles account", async () => {
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));

		await fireEvent.press(screen.getByText("app:auth.withAccount"));
		await waitFor(() => expect(KeycloakAuth.login).toHaveBeenCalledWith());
	});

	it("opens registration directly from the main welcome action", async () => {
		await renderLogin();

		await fireEvent.press(screen.getByText("app:auth.createAccount"));
		await waitFor(() => expect(KeycloakAuth.register).toHaveBeenCalled());
		expect(KeycloakAuth.login).not.toHaveBeenCalled();
	});

	it("keeps an expired session on sign-in instead of prompting for a new account", async () => {
		await renderLogin(AuthStateEnum.TOKEN_INVALID_OR_EXPIRED);
		expect(screen.getByText("app:auth.sessionExpired")).toBeTruthy();
		expect(screen.getByText("app:auth.withAccount")).toBeTruthy();
		expect(screen.queryByText("app:auth.createAccount")).toBeNull();
	});

	it("does not open registration twice while its browser is pending", async () => {
		let cancel!: (error: AuthFailure) => void;
		jest.mocked(KeycloakAuth.register).mockReturnValueOnce(new Promise<KeycloakOAuth2Token>((_resolve, reject) => {
			cancel = reject;
		}));
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.createAccount"));
		await fireEvent.press(screen.getByText("app:auth.createAccount"));
		expect(KeycloakAuth.register).toHaveBeenCalledTimes(1);
		await act(async (): Promise<void> => {
			cancel(new AuthFailure(AUTH_FAILURES.CANCELLED, "dismiss"));
		});
		expect(screen.getByText("app:auth.createAccount")).toBeTruthy();
		expect(screen.queryByText("app:auth.loginFailed")).toBeNull();
	});

	it("says nothing when the player backs out of the browser", async () => {
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));

		await waitFor(() => expect(KeycloakAuth.login).toHaveBeenCalled());
		expect(screen.queryByText(/app:auth\.loginFailed/)).toBeNull();
	});

	it("explains a browser Android closed behind the player, and leads to the account that may exist by now", async () => {
		jest.mocked(KeycloakAuth.register).mockRejectedValue(new AuthFailure(AUTH_FAILURES.INTERRUPTED, "dismiss"));
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.createAccount"));
		await waitFor(() => expect(screen.getByText("app:auth.interrupted.title")).toBeTruthy());
		expect(screen.getByText("app:auth.withAccount")).toBeTruthy();
	});

	it("explains a refusal in the player's words, never the protocol's", async () => {
		jest.mocked(KeycloakAuth.login).mockRejectedValue(new AuthFailure(AUTH_FAILURES.DENIED, "The user denied the request"));
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));

		await waitFor(() => expect(screen.getByText("app:auth.failures.denied")).toBeTruthy());
		expect(screen.getByText("app:auth.loginFailed")).toBeTruthy();
	});

	it("does not start a second authorization while the browser is already opening", async () => {
		let cancel!: (error: AuthFailure) => void;
		const pending = new Promise<KeycloakOAuth2Token>((_resolve, reject) => {
			cancel = reject;
		});
		jest.mocked(KeycloakAuth.login).mockReturnValueOnce(pending);
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));
		await fireEvent.press(screen.getByRole("button", { name: "app:auth.connecting" }));
		expect(KeycloakAuth.login).toHaveBeenCalledTimes(1);
		await act(async (): Promise<void> => {
			cancel(new AuthFailure(AUTH_FAILURES.CANCELLED, "dismiss"));
		});
		expect(screen.getByText("app:auth.withDiscord")).toBeTruthy();
		expect(screen.queryByText("app:auth.loginFailed")).toBeNull();
	});

	it("hands the authorized account to the session, which alone decides what opens", async () => {
		jest.mocked(KeycloakAuth.login).mockResolvedValueOnce({
			access_token: "test-access", refresh_token: "test-refresh", expires_in: 300, refresh_expires_in: 0, token_type: "Bearer", session_state: "test-session", scope: "openid"
		});
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));
		await waitFor(() => expect(mockEnter).toHaveBeenCalledTimes(1));
		expect((mockEnter.mock.calls[0][0] as AuthToken).getAccessToken()).toBe("test-access");
	});

	it("explains a session that could not be entered", async () => {
		mockEnter.mockRejectedValueOnce(new Error("keychain unavailable"));
		jest.mocked(KeycloakAuth.login).mockResolvedValueOnce({
			access_token: "test-access", refresh_token: "test-refresh", expires_in: 300, refresh_expires_in: 0, token_type: "Bearer", session_state: "test-session", scope: "openid"
		});
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));
		await waitFor(() => expect(screen.getByText("app:auth.loginFailed")).toBeTruthy());
		expect(screen.getByText("app:auth.withDiscord")).toBeTruthy();
	});

	it("asks for an update rather than reporting an unknown failure when the server speaks a newer protocol", async () => {
		mockEnter.mockRejectedValueOnce(new AppIncompatibilityFailure(APP_COMPATIBILITY_STATUSES.APP_OUTDATED));
		jest.mocked(KeycloakAuth.login).mockResolvedValueOnce({
			access_token: "test-access", refresh_token: "test-refresh", expires_in: 300, refresh_expires_in: 0, token_type: "Bearer", session_state: "test-session", scope: "openid"
		});
		await renderLogin();
		await fireEvent.press(screen.getByText("app:auth.alreadyHaveAccount"));
		await fireEvent.press(screen.getByText("app:auth.withDiscord"));
		await waitFor(() => expect(screen.getByText("app:boot.appOutdated")).toBeTruthy());
		expect(screen.queryByText("app:auth.failures.unknown")).toBeNull();
	});
});
