<#import "template.ftl" as layout>
<#-- Opened from the mail: the waiting page carries on by itself, wherever it was left. -->
<#assign gameUri = (client.attributes["crownicles.returnUri"])!"">
<@layout.registrationLayout displayRequiredFields=false displayMessage=false; section>
    <#if section = "header">
        ${msg("crowniclesLinkConfirmedTitle")}
    <#elseif section = "form">
        <#if magicLinkContinuation.sameBrowser>
            <p class="instruction">${msg("crowniclesLinkOpened")}</p>
        <#else>
            <p class="instruction crownicles-back-to-game">${msg("crowniclesLinkConfirmed")}</p>
            <p class="instruction crownicles-recent-apps" hidden>${msg("crowniclesBackThroughRecentApps")}</p>
        </#if>
        <div id="kc-form-buttons">
            <#if magicLinkContinuation.sameBrowser>
                <a href="${magicLinkContinuation.url}" class="${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!} crownicles-page-action">${msg("doContinue")}</a>
            <#elseif gameUri?has_content>
                <a href="${gameUri}" class="crownicles-back-to-game ${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!} crownicles-page-action">${msg("crowniclesBackToGame")}</a>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>
