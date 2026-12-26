package com.crownicles.keycloak;

import io.phasetwo.keycloak.magic.auth.magic.continuation.MagicLinkContinuationActionToken;
import io.phasetwo.keycloak.magic.auth.magic.continuation.MagicLinkContinuationLinkActionTokenHandler;
import jakarta.ws.rs.core.Response;
import org.keycloak.authentication.actiontoken.ActionTokenContext;
import org.keycloak.services.managers.AuthenticationSessionManager;

/**
 * Takes over the sign-in link of the magic link extension: opening it only carries on in the browser that asked for it.
 * Anywhere else (another device, a mail scanner, someone tricked into opening it) it shows a page to approve instead.
 * It has the identifier of the handler it extends, and Keycloak keeps the provider with the highest order.
 */
public final class SignInLinkGuard extends MagicLinkContinuationLinkActionTokenHandler {
    private static final int OVERRIDES_EXTENSION = 1;

    @Override
    public int order() { return OVERRIDES_EXTENSION; }

    @Override
    public Response handleToken(MagicLinkContinuationActionToken token, ActionTokenContext<MagicLinkContinuationActionToken> context) {
        var approval = new SignInApproval(context.getSession());
        var tab = WaitingTab.of(token);
        if (!openedWhereItWasAskedFor(token, context)) {
            return approval.ask(tab);
        }
        Response confirmed = super.handleToken(token, context);
        return approval.carryOnHere(tab).orElse(confirmed);
    }

    /** The signed cookie of the browser names the very session waiting for the link. */
    private static boolean openedWhereItWasAskedFor(MagicLinkContinuationActionToken token, ActionTokenContext<MagicLinkContinuationActionToken> context) {
        var current = new AuthenticationSessionManager(context.getSession()).getCurrentRootAuthenticationSession(context.getRealm());
        return current != null && current.getId().equals(token.getSessionId());
    }
}
