package com.crownicles.keycloak;

import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserManager;
import org.keycloak.models.UserModel;

/**
 * A sign-up whose address nobody confirmed yet: nobody ever signed in to it, so it never stands in the way of whoever
 * claims its name or its address. Otherwise a player whose sign-up was interrupted would be told both are taken.
 */
final class PendingSignUp {
    static final String ATTRIBUTE = "registrationPending";

    private PendingSignUp() {}

    static void releaseAddress(KeycloakSession session, RealmModel realm, String email) {
        release(session, realm, session.users().getUserByEmail(realm, email));
    }

    static void releaseName(KeycloakSession session, RealmModel realm, String username) {
        release(session, realm, session.users().getUserByUsername(realm, username));
    }

    private static void release(KeycloakSession session, RealmModel realm, UserModel user) {
        if (user != null && !user.isEmailVerified() && user.getFirstAttribute(ATTRIBUTE) != null) {
            new UserManager(session).removeUser(realm, user);
        }
    }
}
