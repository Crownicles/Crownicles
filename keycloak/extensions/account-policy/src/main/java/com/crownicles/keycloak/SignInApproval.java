package com.crownicles.keycloak;

import io.phasetwo.keycloak.magic.auth.model.MagicLinkContinuationBean;
import io.phasetwo.keycloak.magic.auth.util.MagicLinkConstants;
import jakarta.ws.rs.FormParam;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.keycloak.authentication.authenticators.broker.IdpEmailVerificationAuthenticator;
import org.keycloak.common.util.SecretGenerator;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.UserModel;
import org.keycloak.services.managers.AuthenticationSessionManager;
import org.keycloak.services.resource.RealmResourceProvider;
import org.keycloak.services.util.AuthenticationFlowURLHelper;
import org.keycloak.sessions.AuthenticationSessionModel;

/** Asks whoever opened a sign-in link to approve the browser waiting for it, then lets that browser carry on. */
@Path("")
public final class SignInApproval implements RealmResourceProvider {
    static final String PATH = "crownicles-sign-in";
    /** Only written on the page the signed link opens: knowing it proves the mail was received. */
    private static final String CODE_NOTE = "CROWNICLES_APPROVAL_CODE";
    private static final String FAILED_PAGE = "email-confirmation-error.ftl";
    private static final String ANDROID = "Android";
    private final KeycloakSession session;

    SignInApproval(KeycloakSession session) { this.session = session; }

    Response ask(WaitingTab tab) {
        AuthenticationSessionModel waiting = waitingSession(tab);
        UserModel user = waiting == null ? null : waiting.getAuthenticatedUser();
        if (user == null) {
            return failedPage();
        }
        // Kept from one opening to the next: a mail scanner must not void the page the player is reading
        if (waiting.getAuthNote(CODE_NOTE) == null) {
            waiting.setAuthNote(CODE_NOTE, SecretGenerator.getInstance().randomString());
        }
        var context = session.getContext();
        String action = context.getUri().getBaseUriBuilder().path("realms").path(context.getRealm().getName())
            .path(PATH).build().toString();
        return session.getProvider(LoginFormsProvider.class)
            .setAttribute("approvalUrl", action)
            .setAttribute("approvalAccount", Objects.requireNonNullElse(user.getFirstAttribute("gameUsername"), user.getUsername()))
            .setAttribute("approvalTab", tab.write())
            .setAttribute("approvalCode", waiting.getAuthNote(CODE_NOTE))
            .createForm("sign-in-approval.ftl");
    }

    @POST
    public Response approve(@FormParam("tab") String tab, @FormParam("code") String code) {
        AuthenticationSessionModel waiting = waitingSession(WaitingTab.parse(tab));
        if (!isApprovedBy(waiting, code)) {
            return failedPage();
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

    /**
     * On Android the tab the game opened shares its session with the browser the mail opens in, and coming back to the game
     * through its address would close that tab: the sign-in ends right here instead. An iPhone keeps both apart.
     */
    Optional<Response> carryOnHere(WaitingTab tab) {
        AuthenticationSessionModel waiting = waitingSession(tab);
        var context = session.getContext();
        String browser = context.getRequestHeaders().getHeaderString(HttpHeaders.USER_AGENT);
        if (waiting == null || browser == null || !browser.contains(ANDROID)) {
            return Optional.empty();
        }
        String next = new AuthenticationFlowURLHelper(session, context.getRealm(), context.getUri()).getLastExecutionUrl(waiting).toString();
        return Optional.of(session.getProvider(LoginFormsProvider.class)
            .setAttribute("magicLinkContinuation", new MagicLinkContinuationBean(true, next))
            .createForm("email-confirmation.ftl"));
    }

    /** Whether the mail linking a provider to an account was confirmed, for the page of this browser waiting for it. */
    @GET
    @Path("linked")
    @Produces(MediaType.APPLICATION_JSON)
    public Response linked(@QueryParam("tab_id") String tabId) {
        var root = new AuthenticationSessionManager(session).getCurrentRootAuthenticationSession(session.getContext().getRealm());
        AuthenticationSessionModel waiting = root == null || tabId == null ? null : root.getAuthenticationSessions().get(tabId);
        if (waiting == null) {
            return Response.status(Response.Status.NOT_FOUND).build();
        }
        boolean confirmed = waiting.getAuthNote(IdpEmailVerificationAuthenticator.VERIFY_ACCOUNT_IDP_USERNAME) != null;
        return Response.ok(Map.of("state", confirmed ? MagicLinkConstants.STATE_CONFIRMED : MagicLinkConstants.STATE_PENDING)).build();
    }

    private static boolean isApprovedBy(AuthenticationSessionModel waiting, String code) {
        boolean asked = waiting != null && waiting.getAuthenticatedUser() != null;
        String expected = asked ? waiting.getAuthNote(CODE_NOTE) : null;
        return expected != null && code != null
            && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), code.getBytes(StandardCharsets.UTF_8));
    }

    private Response failedPage() { return session.getProvider(LoginFormsProvider.class).createForm(FAILED_PAGE); }

    /** The sign-in still waiting for its link in the browser that asked for it, or null once it ended or expired. */
    private AuthenticationSessionModel waitingSession(WaitingTab tab) {
        var root = session.authenticationSessions().getRootAuthenticationSession(session.getContext().getRealm(), tab.sessionId());
        AuthenticationSessionModel waiting = root == null ? null : root.getAuthenticationSessions().get(tab.tabId());
        String expiration = waiting == null ? null : waiting.getAuthNote(MagicLinkConstants.SESSION_EXPIRATION);
        return expiration == null || ZonedDateTime.parse(expiration).isBefore(ZonedDateTime.now()) ? null : waiting;
    }

    @Override
    public Object getResource() { return this; }
    @Override
    public void close() {}
}
