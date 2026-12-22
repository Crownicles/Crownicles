<#import "template.ftl" as layout>
<#-- The mail link was opened away from the browser that asked for it: nothing is signed in until the player says so. -->
<@layout.registrationLayout displayRequiredFields=false displayMessage=false; section>
    <#if section = "header">
        ${msg("crowniclesApprovalTitle")}
    <#elseif section = "form">
        <p class="instruction">${msg("crowniclesApprovalRequest", approvalAccount)}</p>
        <form id="crownicles-approval" action="${approvalUrl}" method="post">
            <input type="hidden" name="tab" value="${approvalTab}">
            <input type="hidden" name="code" value="${approvalCode}">
            <div id="kc-form-buttons">
                <button type="submit" class="${properties.kcButtonClass!} ${properties.kcButtonPrimaryClass!} ${properties.kcButtonBlockClass!} ${properties.kcButtonLargeClass!}">${msg("crowniclesApprovalSubmit")}</button>
            </div>
        </form>
        <p class="crownicles-hint">${msg("crowniclesApprovalRefusal")}</p>
    </#if>
</@layout.registrationLayout>
