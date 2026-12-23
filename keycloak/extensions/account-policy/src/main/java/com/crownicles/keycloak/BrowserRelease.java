package com.crownicles.keycloak;

import java.util.List;
import org.keycloak.Config;
import org.keycloak.authentication.AuthenticationFlowContext;
import org.keycloak.authentication.Authenticator;
import org.keycloak.authentication.AuthenticatorFactory;
import org.keycloak.models.AuthenticationExecutionModel;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.models.UserSessionModel;
import org.keycloak.protocol.oidc.OIDCLoginProtocol;
import org.keycloak.provider.ProviderConfigProperty;
import org.keycloak.services.managers.AuthenticationManager;
import org.keycloak.services.resources.LoginActionsService;

/**
 * Forgets the account a browser is still signed in to when the game asks for a new sign-in or sign-up. An Android custom tab
 * shares the cookies of the phone's browser: Keycloak would mail a link to the previous account without asking, or refuse the
 * new one at the very last step. The game itself holds an offline session, which this one does not carry.
 */
public final class BrowserRelease implements Authenticator, AuthenticatorFactory {
    private static final String ID = "crownicles-browser-release";

    public void authenticate(AuthenticationFlowContext context) {
        if (startsAfresh(context)) {
            release(context);
        }
        context.success();
    }

    /** A sign-up always does; a sign-in does when the client asks for one, as the game always does. */
    private static boolean startsAfresh(AuthenticationFlowContext context) {
        String prompt = context.getAuthenticationSession().getClientNote(OIDCLoginProtocol.PROMPT_PARAM);
        return LoginActionsService.REGISTRATION_PATH.equals(context.getFlowPath()) || OIDCLoginProtocol.PROMPT_VALUE_LOGIN.equals(prompt);
    }

    /** The cookie names the account Keycloak would sign in again; the tab's own session is the one it compares at the last step. */
    private static void release(AuthenticationFlowContext context) {
        KeycloakSession session = context.getSession();
        RealmModel realm = context.getRealm();
        var remembered = AuthenticationManager.authenticateIdentityCookie(session, realm, true);
        if (remembered != null) {
            end(session, realm, remembered.session());
            AuthenticationManager.expireIdentityCookie(session);
        }
        end(session, realm, session.sessions().getUserSession(realm, context.getAuthenticationSession().getParentSession().getId()));
    }

    private static void end(KeycloakSession session, RealmModel realm, UserSessionModel signedIn) {
        if (signedIn != null) {
            session.sessions().removeUserSession(realm, signedIn);
        }
    }
    public void action(AuthenticationFlowContext context) { authenticate(context); }
    public boolean requiresUser() { return false; }
    public boolean configuredFor(KeycloakSession session, RealmModel realm, UserModel user) { return true; }
    public void setRequiredActions(KeycloakSession session, RealmModel realm, UserModel user) {}
    public Authenticator create(KeycloakSession session) { return this; }
    public String getId() { return ID; }
    public String getDisplayType() { return "Crownicles browser release"; }
    public String getReferenceCategory() { return ID; }
    public String getHelpText() { return "Forgets the account the browser is signed in to when a new sign-in or sign-up is asked for."; }
    public boolean isConfigurable() { return false; }
    public boolean isUserSetupAllowed() { return false; }
    public AuthenticationExecutionModel.Requirement[] getRequirementChoices() { return new AuthenticationExecutionModel.Requirement[] {AuthenticationExecutionModel.Requirement.REQUIRED, AuthenticationExecutionModel.Requirement.DISABLED}; }
    public List<ProviderConfigProperty> getConfigProperties() { return List.of(); }
    public void init(Config.Scope config) {}
    public void postInit(KeycloakSessionFactory factory) {}
    public void close() {}
}
