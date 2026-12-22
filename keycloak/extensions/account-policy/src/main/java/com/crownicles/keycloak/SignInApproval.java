package com.crownicles.keycloak;

import io.phasetwo.keycloak.magic.auth.model.MagicLinkContinuationBean;
import io.phasetwo.keycloak.magic.auth.util.MagicLinkConstants;
import jakarta.ws.rs.FormParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.ZonedDateTime;
import java.util.Objects;
import org.keycloak.common.util.SecretGenerator;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.UserModel;
import org.keycloak.services.resource.RealmResourceProvider;
import org.keycloak.sessions.AuthenticationSessionModel;

/** Asks whoever opened a sign-in link to approve the browser waiting for it, then lets that browser carry on. */
@Path("")
public final class SignInApproval implements RealmResourceProvider {
    static final String PATH = "crownicles-sign-in";
    /** Only written on the page the signed link opens: knowing it proves the mail was received. */
    private static final String CODE_NOTE = "CROWNICLES_APPROVAL_CODE";
    private static final String FAILED_PAGE = "email-confirmation-error.ftl";
    private final KeycloakSession session;

    SignInApproval(KeycloakSession session) { this.session = session; }

    Response ask(String sessionId, String tabId) {
        AuthenticationSessionModel waiting = waitingSession(sessionId, tabId);
        UserModel user = waiting == null ? null : waiting.getAuthenticatedUser();
        if (user == null) {
            return page(FAILED_PAGE);
        }
        // Kept from one opening to the next: a mail scanner must not void the page the player is reading
        if (waiting.getAuthNote(CODE_NOTE) == null) {
            waiting.setAuthNote(CODE_NOTE, SecretGenerator.getInstance().randomString());
        }
        var context = session.getContext();
        String action = context.getUri().getBaseUriBuilder().path("realms").path(context.getRealm().getName())
            .path(PATH).path(sessionId).path(tabId).build().toString();
        return session.getProvider(LoginFormsProvider.class)
            .setAttribute("approvalUrl", action)
            .setAttribute("approvalAccount", Objects.requireNonNullElse(user.getFirstAttribute("gameUsername"), user.getUsername()))
            .setAttribute("approvalCode", waiting.getAuthNote(CODE_NOTE))
            .createForm("sign-in-approval.ftl");
    }

    @POST
    @Path("{sessionId}/{tabId}")
    public Response approve(@PathParam("sessionId") String sessionId, @PathParam("tabId") String tabId, @FormParam("code") String code) {
        AuthenticationSessionModel waiting = waitingSession(sessionId, tabId);
        if (!isApprovedBy(waiting, code)) {
            return page(FAILED_PAGE);
        }
        session.getContext().setClient(waiting.getClient());
        waiting.removeAuthNote(CODE_NOTE);
        waiting.getAuthenticatedUser().setEmailVerified(true);
        waiting.setAuthNote(MagicLinkConstants.SESSION_CONFIRMED, "true");
        waiting.setAuthNote(MagicLinkConstants.MLC_STATE, MagicLinkConstants.STATE_CONFIRMED);
        return session.getProvider(LoginFormsProvider.class)
            .setAttribute("magicLinkContinuation", new MagicLinkContinuationBean(false, waiting.getRedirectUri()))
            .createForm("email-confirmation.ftl");
    }

    private static boolean isApprovedBy(AuthenticationSessionModel waiting, String code) {
        boolean asked = waiting != null && waiting.getAuthenticatedUser() != null;
        return asked && matches(waiting.getAuthNote(CODE_NOTE), code);
    }

    private Response page(String template) { return session.getProvider(LoginFormsProvider.class).createForm(template); }

    /** The sign-in still waiting for its link in the browser that asked for it, or null once it ended or expired. */
    private AuthenticationSessionModel waitingSession(String sessionId, String tabId) {
        var root = session.authenticationSessions().getRootAuthenticationSession(session.getContext().getRealm(), sessionId);
        AuthenticationSessionModel waiting = root == null ? null : root.getAuthenticationSessions().get(tabId);
        String expiration = waiting == null ? null : waiting.getAuthNote(MagicLinkConstants.SESSION_EXPIRATION);
        return expiration == null || ZonedDateTime.parse(expiration).isBefore(ZonedDateTime.now()) ? null : waiting;
    }

    private static boolean matches(String expected, String provided) {
        return expected != null && provided != null
            && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), provided.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public Object getResource() { return this; }
    @Override
    public void close() {}
}
