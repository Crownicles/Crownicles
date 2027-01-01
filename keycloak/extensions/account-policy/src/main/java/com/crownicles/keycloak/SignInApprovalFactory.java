package com.crownicles.keycloak;

import org.keycloak.Config;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.services.resource.RealmResourceProvider;
import org.keycloak.services.resource.RealmResourceProviderFactory;

/** Serves the approval of a sign-in link under /realms/{realm}/crownicles-sign-in. */
public final class SignInApprovalFactory implements RealmResourceProviderFactory {
    public RealmResourceProvider create(KeycloakSession session) { return new SignInApproval(session); }
    public String getId() { return SignInApproval.PATH; }
    public void init(Config.Scope config) {}
    public void postInit(KeycloakSessionFactory factory) {}
    public void close() {}
}
