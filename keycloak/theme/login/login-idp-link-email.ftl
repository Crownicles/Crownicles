<#import "template.ftl" as layout>
<#-- Keycloak's own page asks to come back and click: this one waits for the link, as the sign-in link page does. -->
<#assign tabId = (url.loginAction?matches(".*[?&]tab_id=([^&]+).*")?groups[1])!"">
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        ${msg("emailLinkIdpTitle", idpDisplayName)}
    <#elseif section = "show-username">
        <#-- The page has its own button to start again: crownicles.css then leaves out the one next to the account. -->
        <span class="crownicles-own-restart" hidden></span>
    <#elseif section = "form">
        <p class="instruction">${msg("crowniclesProviderLinkSent", idpDisplayName)}</p>
        <p id="crownicles-link-status" class="crownicles-status" role="status"
           data-polling="${url.loginAction?keep_before("/login-actions/")}/crownicles-sign-in/linked?tab_id=${tabId}">
            <span class="crownicles-spinner" aria-hidden="true"></span>
            <span>${msg("crowniclesLinkWaiting")}</span>
        </p>
        <p id="crownicles-link-expired" class="crownicles-hint" role="alert" hidden>${msg("crowniclesLinkExpired")}</p>
        <p id="crownicles-link-opened" class="crownicles-status" role="status" hidden>${msg("crowniclesLinkOpened")}</p>
        <div id="kc-form-buttons">
            <a id="crownicles-link-continue" href="${url.loginAction}" class="${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!} crownicles-page-action" hidden>${msg("crowniclesLinkContinue")}</a>
            <a href="${url.loginRestartFlowUrl}" class="${properties.kcButtonClass!} ${properties.kcButtonDefaultClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!} crownicles-page-action">${msg("crowniclesLinkOtherAddress")}</a>
        </div>
        <p class="crownicles-hint">${msg("crowniclesLinkSpam")}</p>
    </#if>
</@layout.registrationLayout>
