package com.crownicles.keycloak;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.keycloak.broker.oidc.mappers.AbstractJsonUserAttributeMapper;
import org.keycloak.broker.provider.AbstractIdentityProviderMapper;
import org.keycloak.broker.provider.BrokeredIdentityContext;
import org.keycloak.broker.provider.IdentityProviderMapper;
import org.keycloak.models.IdentityProviderMapperModel;
import org.keycloak.models.IdentityProviderSyncMode;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.provider.ProviderConfigProperty;

/**
 * Forgets the address of a brokered identity its provider has not verified, before the first login flow reads it: it
 * proves nothing, so it may neither be marked as verified, nor match an account, nor keep its owner from using it.
 */
public final class VerifiedAddressOnly extends AbstractIdentityProviderMapper {
    private static final String ID = "crownicles-verified-address-only";
    private static final String VERIFIED_CLAIM = "verified";
    private static final Set<IdentityProviderSyncMode> SYNC_MODES = EnumSet.allOf(IdentityProviderSyncMode.class);

    @Override
    public void preprocessFederatedIdentity(KeycloakSession session, RealmModel realm, IdentityProviderMapperModel mapper, BrokeredIdentityContext context) {
        if (!isVerified(context)) {
            context.setEmail(null);
        }
        else if (context.getEmail() != null) {
            // The provider proved the address, which a sign-up nobody confirmed never did
            PendingSignUp.releaseAddress(session, realm, context.getEmail());
        }
    }

    /** Anything but an explicit confirmation, a missing claim included, counts as unverified. */
    private static boolean isVerified(BrokeredIdentityContext context) {
        return context.getContextData().get(AbstractJsonUserAttributeMapper.CONTEXT_JSON_NODE) instanceof JsonNode profile
            && profile.path(VERIFIED_CLAIM).asBoolean(false);
    }

    @Override
    public boolean supportsSyncMode(IdentityProviderSyncMode syncMode) { return SYNC_MODES.contains(syncMode); }
    @Override
    public String getId() { return ID; }
    @Override
    public String[] getCompatibleProviders() { return new String[] {IdentityProviderMapper.ANY_PROVIDER}; }
    @Override
    public String getDisplayCategory() { return "Preprocessor"; }
    @Override
    public String getDisplayType() { return "Crownicles verified address only"; }
    @Override
    public String getHelpText() { return "Ignores the address of the identity unless its provider says it is verified."; }
    @Override
    public List<ProviderConfigProperty> getConfigProperties() { return List.of(); }
}
