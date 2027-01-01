<#import "template.ftl" as layout>
<#-- The first Discord sign-in of a player whose address already has an account: one thing to do, and a way out. -->
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        ${msg("confirmLinkIdpTitle")}
    <#elseif section = "form">
        <#-- Keycloak's message names the address both accounts share. -->
        <#if message?has_content>
            <p class="instruction">${message.summary}</p>
        </#if>
        <p class="instruction">${msg("crowniclesProviderLinkExplanation", idpDisplayName)}</p>
        <form id="kc-register-form" action="${url.loginAction}" method="post">
            <div id="kc-form-buttons">
                <button type="submit" class="${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!}" name="submitAction" id="linkAccount" value="linkAccount">${msg("confirmLinkIdpContinue", idpDisplayName)}</button>
                <a href="${url.loginRestartFlowUrl}" class="${properties.kcButtonClass!} ${properties.kcButtonDefaultClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!} crownicles-page-action">${msg("crowniclesLinkOtherAddress")}</a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
