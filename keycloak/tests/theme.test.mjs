import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const REALM = JSON.parse(readFileSync(new URL("../realm.json", import.meta.url), "utf8"));
const REFERENCE = "fr";

function messages(kind, locale) {
	const text = readFileSync(new URL(`../theme/${kind}/messages/messages_${locale}.properties`, import.meta.url), "utf8");
	return Object.fromEntries([...text.matchAll(/^([^#\s=]+)=(.*)$/gmu)].map(([, key, value]) => [key, value]));
}

function placeholders(value) {
	return [...new Set(value.match(/\{\d\}/gu) ?? [])].sort();
}

function linkMinutes(alias) {
	return Number(REALM.authenticatorConfig.find(({alias: name}) => name === alias).config.TIMEOUT);
}

for (const kind of ["login", "email"]) {
	test(`theme: the ${kind} wordings exist in every language of the realm, with the same placeholders`, () => {
		const reference = messages(kind, REFERENCE);
		const files = readdirSync(new URL(`../theme/${kind}/messages`, import.meta.url));
		assert.deepEqual(files.sort(), REALM.supportedLocales.map(locale => `messages_${locale}.properties`).sort());
		for (const locale of REALM.supportedLocales) {
			const translated = messages(kind, locale);
			assert.deepEqual(Object.keys(translated).sort(), Object.keys(reference).sort(), locale);
			for (const [key, value] of Object.entries(reference)) assert.deepEqual(placeholders(translated[key]), placeholders(value), `${locale} ${key}`);
		}
	});
}

test("theme: the mail announces the real duration of its link, which ends before the sign-in it belongs to", () => {
	const minutes = linkMinutes("crownicles-signin-link");
	assert.equal(linkMinutes("crownicles-signup-link"), minutes);
	assert.ok(REALM.accessCodeLifespanLogin > minutes * 60);
	for (const locale of REALM.supportedLocales) {
		const {magicLinkContinuationBody, magicLinkContinuationBodyHtml} = messages("email", locale);
		for (const body of [magicLinkContinuationBody, magicLinkContinuationBodyHtml]) assert.match(body, new RegExp(`\\b${minutes}\\b`, "u"), locale);
	}
});

test("theme: the plain page covers the photo Keycloak paints on the body, seen beside the column of a wide screen", () => {
	const css = readFileSync(new URL("../theme/login/resources/css/crownicles.css", import.meta.url), "utf8");
	const [, selectors] = css.match(/^html,\n([^{]+)\{\n\tbackground: var\(--crownicles-paper\) !important;/mu);

	// Keycloak puts `login-pf` on the html element, not on the body.
	assert.ok(selectors.split(",").map(selector => selector.trim()).includes("body"));
});
