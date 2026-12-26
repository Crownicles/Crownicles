import {
	AuthToken, AuthTokenData
} from "@/src/authentication/AuthToken";
import { KeycloakAuth } from "@/src/authentication/KeycloakAuth";
import { KeycloakOAuth2Token } from "@/src/authentication/KeycloakOAuth2Token";

function tokenData(overrides: Partial<AuthTokenData> = {}): AuthTokenData {
	return {
		accessToken: "access-token",
		refreshToken: "refresh-token",
		accessTokenExpiresAt: new Date(Date.now() + 60_000),
		refreshTokenExpiresAt: new Date(Date.now() + 120_000),
		...overrides
	};
}

function refreshedToken(): KeycloakOAuth2Token {
	return {
		access_token: "new-access-token",
		expires_in: 60,
		refresh_expires_in: 120,
		refresh_token: "new-refresh-token",
		token_type: "Bearer",
		session_state: "session",
		scope: "openid"
	};
}

describe("AuthToken", () => {
	afterEach((): void => {
		jest.restoreAllMocks();
	});

	it("round-trips through secure storage JSON", () => {
		const token = new AuthToken(tokenData());

		expect(AuthToken.fromJsonString(token.toJsonString()).getAccessToken()).toBe("access-token");
	});

	it("restores offline Keycloak tokens from secure storage and can still refresh them", async () => {
		const offlineToken = refreshedToken();
		offlineToken.expires_in = 0;
		offlineToken.refresh_expires_in = 0;
		offlineToken.scope = "openid offline_access";
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockResolvedValue(refreshedToken());
		const token = AuthToken.fromKeycloakOAuth2Token(offlineToken);
		const restoredToken = AuthToken.fromJsonString(token.toJsonString());

		expect(restoredToken.getAccessToken()).toBeNull();
		await expect(restoredToken.refreshIfNeeded()).resolves.toBe(true);
		expect(refresh).toHaveBeenCalledWith(offlineToken.refresh_token);
		expect(restoredToken.getAccessToken()).toBe("new-access-token");
	});

	it("refreshes an expired access token while the refresh token is valid", async () => {
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockResolvedValue(refreshedToken());
		const token = new AuthToken(tokenData({
			accessTokenExpiresAt: new Date(Date.now() - 1)
		}));

		await expect(token.refreshIfNeeded()).resolves.toBe(true);
		expect(refresh).toHaveBeenCalledWith("refresh-token");
		expect(token.getAccessToken()).toBe("new-access-token");
	});

	it("refreshes an access about to expire, since it could expire on its way to the server", async () => {
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockResolvedValue(refreshedToken());
		await expect(new AuthToken(tokenData({ accessTokenExpiresAt: new Date(Date.now() + 10_000) })).refreshIfNeeded()).resolves.toBe(true);
		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it("shares one refresh between concurrent consumers", async () => {
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockResolvedValue(refreshedToken());
		const token = new AuthToken(tokenData({ accessTokenExpiresAt: new Date(Date.now() - 1) }));
		await expect(Promise.all([token.refreshIfNeeded(), token.refreshIfNeeded()])).resolves.toEqual([true, true]);
		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it("preserves a temporary failure and allows a later refresh instead of invalidating the session", async () => {
		const failure = new TypeError("Network unavailable");
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockRejectedValueOnce(failure)
			.mockResolvedValue(refreshedToken());
		const token = new AuthToken(tokenData({ accessTokenExpiresAt: new Date(Date.now() - 1) }));
		await expect(token.refreshIfNeeded()).rejects.toBe(failure);
		await expect(token.refreshIfNeeded()).resolves.toBe(true);
		expect(refresh).toHaveBeenCalledTimes(2);
		expect(token.getAccessToken()).toBe("new-access-token");
	});

	it("does not refresh when both tokens are expired", async () => {
		const refresh = jest.spyOn(KeycloakAuth, "refresh");
		const token = new AuthToken(tokenData({
			accessTokenExpiresAt: new Date(Date.now() - 2),
			refreshTokenExpiresAt: new Date(Date.now() - 1)
		}));

		await expect(token.refreshIfNeeded()).resolves.toBe(false);
		expect(refresh).not.toHaveBeenCalled();
		expect(token.getAccessToken()).toBeNull();
	});

	it("keeps offline refresh tokens usable until Keycloak revokes them", async () => {
		const offlineToken = refreshedToken();
		offlineToken.refresh_expires_in = 0;
		offlineToken.scope = "openid offline_access";
		const refresh = jest.spyOn(KeycloakAuth, "refresh").mockResolvedValue(offlineToken);
		const token = new AuthToken(tokenData({
			accessTokenExpiresAt: new Date(Date.now() - 1),
			refreshTokenExpiresAt: "never"
		}));

		await expect(token.refreshIfNeeded()).resolves.toBe(true);
		expect(refresh).toHaveBeenCalledWith("refresh-token");
		expect(token.toJsonString()).toContain('"refreshTokenExpiresAt":"never"');
	});
});
