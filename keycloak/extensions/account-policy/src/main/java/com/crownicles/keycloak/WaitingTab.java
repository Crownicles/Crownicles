package com.crownicles.keycloak;

import io.phasetwo.keycloak.magic.auth.magic.continuation.MagicLinkContinuationActionToken;

/** The browser tab waiting for its sign-in link, as the page asking for an approval carries it. */
record WaitingTab(String sessionId, String tabId) {
    private static final String SEPARATOR = "/";

    static WaitingTab of(MagicLinkContinuationActionToken token) { return new WaitingTab(token.getSessionId(), token.getTabId()); }

    /** Anything the page did not write names no tab, and finds none. */
    static WaitingTab parse(String written) {
        String[] parts = written == null ? new String[0] : written.split(SEPARATOR, 2);
        return parts.length == 2 ? new WaitingTab(parts[0], parts[1]) : new WaitingTab("", "");
    }

    String write() { return sessionId + SEPARATOR + tabId; }
}
