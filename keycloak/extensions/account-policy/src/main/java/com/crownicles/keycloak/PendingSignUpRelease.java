package com.crownicles.keycloak;

import java.util.List;
import org.keycloak.Config;
import org.keycloak.authentication.FormAction;
import org.keycloak.authentication.FormActionFactory;
import org.keycloak.authentication.FormContext;
import org.keycloak.authentication.ValidationContext;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.AuthenticationExecutionModel;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.provider.ProviderConfigProperty;

/** Placed before the account creation, whose uniqueness checks must no longer see the unconfirmed sign-ups it replaces. */
public final class PendingSignUpRelease implements FormAction, FormActionFactory {
    private static final String ID = "crownicles-pending-sign-up-release";

    public void validate(ValidationContext context) {
        var data = context.getHttpRequest().getDecodedFormParameters();
        String username = data.getFirst("username");
        String email = data.getFirst("email");
        if (username != null && !username.isBlank()) {
            PendingSignUp.releaseName(context.getSession(), context.getRealm(), username.trim());
        }
        if (email != null && !email.isBlank()) {
            PendingSignUp.releaseAddress(context.getSession(), context.getRealm(), email.trim());
        }
        context.success();
    }
    public void success(FormContext context) {}
    public void buildPage(FormContext context, LoginFormsProvider form) {}
    public boolean requiresUser() { return false; }
    public boolean configuredFor(KeycloakSession session, RealmModel realm, UserModel user) { return true; }
    public void setRequiredActions(KeycloakSession session, RealmModel realm, UserModel user) {}
    public FormAction create(KeycloakSession session) { return this; }
    public String getId() { return ID; }
    public String getDisplayType() { return "Crownicles pending sign-up release"; }
    public String getReferenceCategory() { return ID; }
    public String getHelpText() { return "Frees the name and the address held by a sign-up nobody confirmed."; }
    public boolean isConfigurable() { return false; }
    public boolean isUserSetupAllowed() { return false; }
    public AuthenticationExecutionModel.Requirement[] getRequirementChoices() { return new AuthenticationExecutionModel.Requirement[] {AuthenticationExecutionModel.Requirement.REQUIRED, AuthenticationExecutionModel.Requirement.DISABLED}; }
    public List<ProviderConfigProperty> getConfigProperties() { return List.of(); }
    public void init(Config.Scope config) {}
    public void postInit(KeycloakSessionFactory factory) {}
    public void close() {}
}
