<#import "template.ftl" as layout>
<#macro pageAction href label kind="">
    <div id="kc-form-buttons">
        <a class="${kind} crownicles-page-action ${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!}" href="${href}">${label}</a>
    </div>
</#macro>
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        <#if messageHeader??>
            ${kcSanitize(msg("${messageHeader}"))?no_esc}
        <#else>
            ${message.summary}
        </#if>
    <#elseif section = "form">
    <div id="kc-info-message">
        <#-- A link confirmed from the mail: the game still waits in its own tab, which its address would close on Android. -->
        <#assign awaitedByGame = message.summary == msg("identityProviderLinkSuccess")>
        <#if awaitedByGame>
            <p class="instruction crownicles-recent-apps" hidden>${msg("crowniclesBackThroughRecentApps")}</p>
        </#if>
        <p class="instruction<#if awaitedByGame> crownicles-back-to-game</#if>">${message.summary}<#if requiredActions??><#list requiredActions>: <b><#items as reqActionItem>${kcSanitize(msg("requiredAction.${reqActionItem}"))?no_esc}<#sep>, </#items></b></#list><#else></#if></p>
        <#-- Keycloak refuses a custom scheme as base URL: the game's own address is kept in a client attribute. -->
        <#assign gameUri = (client.attributes["crownicles.returnUri"])!"">
        <#if skipLink??>
        <#elseif pageRedirectUri?has_content>
            <@pageAction href=pageRedirectUri label=msg("backToApplication")/>
        <#elseif actionUri?has_content>
            <@pageAction href=actionUri label=msg("proceedWithAction")/>
        <#elseif gameUri?has_content>
            <#-- In the game's sheet, this ends the browser session; in the phone's browser, it opens the game. -->
            <@pageAction href=gameUri label=msg("crowniclesBackToGame") kind=awaitedByGame?then("crownicles-back-to-game", "")/>
        <#elseif (client.baseUrl)?has_content>
            <@pageAction href=client.baseUrl label=msg("backToApplication")/>
        <#else>
            <p class="instruction">${msg("crowniclesReturnToGame")}</p>
        </#if>
    </div>
    </#if>
</@layout.registrationLayout>
